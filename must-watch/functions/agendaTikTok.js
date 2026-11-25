/*
 * A agenda de posts do TikTok (Admin → Divulgação → Agenda): o app prepara a semana e o admin aprova;
 * aqui o servidor conversa com o Zernio (zernio.com: o agendador aprovado pelo TikTok, que publica no
 * horário), com a chave da API guardada no banco — admin/zernio, que só o servidor lê (regras: o
 * app nunca recebe a chave de volta). Regras da agenda: src/utils/agendaPosts.js.
 *
 * Chamáveis (só admin):
 *   zernioConfigurar({ chave?, contaId?, privacidade? })
 *       guarda a chave (conferida no Zernio antes) e a conta do TikTok escolhida
 *       → { conectado, contas: [{ id, nome, plataforma }], contaId, privacidades: [{ valor, rotulo }], privacidade, criador }
 *   agendarPostsTikTok({ semana, dias?, testar? })
 *       agenda no Zernio os dias aprovados da semana (agendaPosts/{segunda}) que ainda dão tempo;
 *       testar: true só confere (dryRun do Zernio: não publica nem muda nada)
 *       → { agendados: [dia], erros: [{ dia, erro }], teste?: [{ dia, pode, motivo }] }
 *   cancelarPostTikTok({ semana, dia })     tira o post do Zernio; o dia volta a rascunho
 *   situacaoPostsTikTok({ semana })         confere no Zernio o que já saiu (publicado / falhou)
 * Leituras: admin/zernio, agendaPosts/config e a semana (1 cada); gravações: a semana (1 por chamada).
 */
const BASE = 'https://zernio.com/api/v1'
const ESPERA = 30_000

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { FieldValue } = require('firebase-admin/firestore')
  const { adminRequired } = require('./comum')
  const regras = () => require('./gerado/dublagem.cjs')
  const opcoes = { ...REGION_OPTIONS, timeoutSeconds: 120, memory: '256MiB', maxInstances: 2 }

  async function zernio(chave, caminho, { metodo = 'GET', corpo } = {}) {
    const r = await fetch(`${BASE}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${chave}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(ESPERA),
    }).catch((e) => { throw new HttpsError('unavailable', `O Zernio não respondeu (${e?.message || e}).`) })
    const dados = await r.json().catch(() => ({}))
    if (r.status === 401 || r.status === 403) throw new HttpsError('permission-denied', 'O Zernio recusou a chave da API: confira em Agenda → Conexão.')
    if (!r.ok) throw new HttpsError('failed-precondition', `O Zernio respondeu ${r.status}: ${dados?.error || dados?.message || 'sem detalhe'}`)
    return dados
  }

  const lerConfig = async () => (await db.doc('admin/zernio').get()).data() || {}
  async function chaveRequired() {
    const c = await lerConfig()
    if (!c.chave) throw new HttpsError('failed-precondition', 'Conecte o Zernio primeiro (Agenda → Conexão: a chave da API).')
    if (!c.contaId) throw new HttpsError('failed-precondition', 'Escolha a conta do TikTok em Agenda → Conexão.')
    return c
  }
  const semanaRequired = (request) => {
    const semana = String(request.data?.semana || '')
    if (!regras().ehDia(semana)) throw new HttpsError('invalid-argument', 'Semana inválida.')
    return semana
  }

  async function contasEPrivacidades(chave, contaId) {
    const { accounts = [] } = await zernio(chave, '/accounts')
    const contas = accounts.filter((a) => a.platform === 'tiktok' && a.isActive !== false)
      .map((a) => ({ id: String(a._id), nome: a.displayName || a.username || 'TikTok', usuario: a.username || '', plataforma: a.platform }))
    const conta = contas.find((c) => c.id === contaId) || (contas.length === 1 ? contas[0] : null)
    let privacidades = []
    let criador = null
    if (conta) {
      const info = await zernio(chave, `/accounts/${encodeURIComponent(conta.id)}/tiktok/creator-info`).catch(() => null)
      privacidades = (info?.privacyLevels || []).map((p) => ({ valor: p.value, rotulo: p.label || p.value }))
      criador = info?.creator ? { nome: info.creator.nickname || '', foto: info.creator.avatarUrl || '', podePostar: info.creator.canPostMore !== false } : null
    }
    return { contas, conta, privacidades, criador }
  }

  exports.zernioConfigurar = onCall(opcoes, async (request) => {
    adminRequired(request, 'Só o admin conecta o Zernio.')
    const atual = await lerConfig()
    const novaChave = typeof request.data?.chave === 'string' ? request.data.chave.trim() : ''
    const chave = novaChave || atual.chave
    if (!chave) return { conectado: false, contas: [], privacidades: [] }
    const pedida = typeof request.data?.contaId === 'string' ? request.data.contaId : atual.contaId
    const { contas, conta, privacidades, criador } = await contasEPrivacidades(chave, pedida)
    const valores = privacidades.map((p) => p.valor)
    const pedidaPrivacidade = typeof request.data?.privacidade === 'string' ? request.data.privacidade : atual.privacidade
    // a privacidade é escolha do admin (o TikTok exige): sem escolha válida, fica vazia até ele escolher
    const privacidade = valores.includes(pedidaPrivacidade) ? pedidaPrivacidade : ''
    await db.doc('admin/zernio').set({
      chave, contaId: conta?.id || '', contaNome: conta?.nome || '', privacidade, atualizadoEm: Date.now(),
    }, { merge: true })
    return { conectado: true, contas, contaId: conta?.id || '', privacidades, privacidade, criador }
  })

  // o pedido do Zernio para um dia
  function pedidoDoDia(dia, post, config, horario, testar) {
    const { instanteDoPost, textosDoTikTok, FUSO_AGENDA } = regras()
    const { titulo, descricao } = textosDoTikTok(post.legenda)
    return {
      content: titulo || descricao.slice(0, 90),
      mediaItems: (post.imagens || []).map((url) => ({ type: 'image', url })),
      platforms: [{ platform: 'tiktok', accountId: config.contaId }],
      scheduledFor: instanteDoPost(dia, horario),
      timezone: FUSO_AGENDA,
      tiktokSettings: {
        privacyLevel: config.privacidade,
        allowComment: true,
        contentPreviewConfirmed: true, // o admin viu a prévia e aprovou a semana na Agenda
        expressConsentGiven: true,
        description: descricao,
        autoAddMusic: true,
        photoCoverIndex: 0,
        // o dia do app é o próprio Must Watch falando de si: a divulgação "Sua marca" do TikTok
        ...(post.tipo === 'app' ? { commercialContentType: 'brand_organic' } : {}),
      },
      metadata: { origem: 'must-watch-agenda', dia, tipo: post.tipo },
      ...(testar ? { dryRun: true } : {}),
    }
  }

  exports.agendarPostsTikTok = onCall(opcoes, async (request) => {
    adminRequired(request, 'Só o admin agenda os posts.')
    const semana = semanaRequired(request)
    const testar = request.data?.testar === true
    const config = await chaveRequired()
    if (!config.privacidade) throw new HttpsError('failed-precondition', 'Escolha quem vê os posts (a privacidade) em Agenda → Conexão.')
    const [agenda, semanaDoc] = await Promise.all([db.doc('agendaPosts/config').get(), db.doc(`agendaPosts/${semana}`).get()])
    // o horário de cada dia (teste A/B: dias alternados entre config.horario e config.horarioB)
    const horarioDe = (dia) => regras().horarioDoDia(dia, agenda.data() || {})
    const dias = semanaDoc.data()?.dias || {}
    const pedidos = Array.isArray(request.data?.dias) ? request.data.dias.map(String) : Object.keys(dias)
    const agora = Date.now()
    const alvo = pedidos.filter((d) => dias[d] && (testar ? dias[d].imagens?.length : regras().podeAgendar(dias[d], d, horarioDe(d), agora))).sort()
    const resultado = { agendados: [], erros: [], ...(testar ? { teste: [] } : {}) }
    const mudancas = {}
    const usados = [] // [tipo, id, dia]: o que foi agendado (para a escolha não repetir)
    for (const dia of alvo) {
      const post = dias[dia]
      try {
        const r = await zernio(config.chave, '/posts', { metodo: 'POST', corpo: pedidoDoDia(dia, post, config, horarioDe(dia), testar) })
        if (testar) {
          const t = (r.tiktok || [])[0] || {}
          resultado.teste.push({ dia, pode: r.canPublish !== false && t.canPublish !== false, motivo: t.reason || '' })
          continue
        }
        const id = r.post?._id
        if (!id) throw new Error('o Zernio não devolveu o post')
        mudancas[`dias.${dia}.estado`] = 'agendado'
        mudancas[`dias.${dia}.zernioId`] = String(id)
        mudancas[`dias.${dia}.agendadoPara`] = regras().instanteDoPost(dia, horarioDe(dia))
        mudancas[`dias.${dia}.erro`] = ''
        if (post.alvo?.id) usados.push([post.tipo, String(post.alvo.id), dia])
        resultado.agendados.push(dia)
      } catch (e) {
        const erro = String(e?.message || e).slice(0, 300)
        if (!testar) {
          mudancas[`dias.${dia}.estado`] = 'erro'
          mudancas[`dias.${dia}.erro`] = erro
        }
        resultado.erros.push({ dia, erro })
      }
    }
    if (Object.keys(mudancas).length) await db.doc(`agendaPosts/${semana}`).update({ ...mudancas, atualizadoEm: agora })
    // o que foi agendado (para a escolha não repetir a mesma voz, personagem ou obra em 90 dias): o
    // mapa aninhado com merge (um caminho com ponto no set viraria um campo com ponto no nome)
    if (usados.length) {
      const recentes = {}
      for (const [tipo, id, dia] of usados) (recentes[tipo] ||= {})[id] = dia
      await db.doc('agendaPosts/config').set({ recentes }, { merge: true }).catch(() => {})
    }
    return resultado
  })

  exports.cancelarPostTikTok = onCall(opcoes, async (request) => {
    adminRequired(request, 'Só o admin cancela os posts.')
    const semana = semanaRequired(request)
    const dia = String(request.data?.dia || '')
    const config = await chaveRequired()
    const post = (await db.doc(`agendaPosts/${semana}`).get()).data()?.dias?.[dia]
    if (!post) throw new HttpsError('not-found', 'Esse dia não está na agenda.')
    if (post.zernioId) {
      await zernio(config.chave, `/posts/${encodeURIComponent(post.zernioId)}`, { metodo: 'DELETE' }).catch((e) => {
        // já saiu (publicado não se apaga): fica como está
        if (!/404/.test(String(e?.message))) throw e
      })
    }
    await db.doc(`agendaPosts/${semana}`).update({
      [`dias.${dia}.estado`]: 'rascunho', [`dias.${dia}.zernioId`]: FieldValue.delete(), [`dias.${dia}.erro`]: '', atualizadoEm: Date.now(),
    })
    return { ok: true }
  })

  exports.situacaoPostsTikTok = onCall(opcoes, async (request) => {
    adminRequired(request, 'Só o admin vê a agenda.')
    const semana = semanaRequired(request)
    const config = await lerConfig()
    if (!config.chave) return { atualizados: 0 }
    const dias = (await db.doc(`agendaPosts/${semana}`).get()).data()?.dias || {}
    const mudancas = {}
    await Promise.all(Object.entries(dias).filter(([, p]) => p?.zernioId && p.estado === 'agendado').map(async ([dia, p]) => {
      const r = await zernio(config.chave, `/posts/${encodeURIComponent(p.zernioId)}`).catch(() => null)
      const s = r?.post?.status
      const alvo = (r?.post?.platforms || [])[0] || {}
      if (s === 'published') {
        mudancas[`dias.${dia}.estado`] = 'publicado'
        if (alvo.platformPostUrl) mudancas[`dias.${dia}.link`] = alvo.platformPostUrl
      } else if (s === 'failed' || s === 'partial' || s === 'cancelled') {
        mudancas[`dias.${dia}.estado`] = 'erro'
        mudancas[`dias.${dia}.erro`] = String(alvo.errorMessage || `O Zernio marcou o post como ${s}.`).slice(0, 300)
      }
    }))
    if (Object.keys(mudancas).length) await db.doc(`agendaPosts/${semana}`).update({ ...mudancas, atualizadoEm: Date.now() })
    return { atualizados: Object.keys(mudancas).filter((k) => k.endsWith('.estado')).length }
  })
}

module.exports = { registrar }
