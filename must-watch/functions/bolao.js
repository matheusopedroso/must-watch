/*
 * Bolão do Oscar (a tela: views/BolaoView.vue; as regras: src/utils/bolao.js, no gerado/dublagem.cjs).
 * Só as funções gravam (firestore.rules): o prazo, o tamanho dos grupos e os pontos ficam do lado de cá.
 *   bolaoSalvar         grava os palpites de quem chama, até a hora da cerimônia
 *   bolaoGrupo          cria um grupo de amigos, entra por código ou sai
 *   bolaoApurar         de 30 em 30 min, da hora da cerimônia até 12 h depois: lê os palpites e os
 *                       vencedores (a mesma leitura da tela Indicados, functions/premios.js) e grava o
 *                       placar geral, o de cada grupo (já com os palpites de todo mundo) e a posição de
 *                       cada um. Fora dessa janela, não lê nada.
 *   bolaoApurarAgora    a mesma apuração, pelo admin (vencedor corrigido na Wikipédia depois da noite)
 * Avisos no celular (só para quem ligou os avisos e não desligou o tipo "Bolão do Oscar"), um de cada
 * por ano: 2 h antes de fechar, para quem não fez as principais; e o resultado, na primeira apuração
 * que já tem o Melhor Filme. Rodam no mesmo bolaoApurar.
 * Leituras de quem joga: o próprio palpite (1), o placar geral (1) e os grupos dele (1 cada).
 */
const crypto = require('crypto')
const { acessoRequired, adminRequired } = require('./comum')

const regras = () => require('./gerado/dublagem.cjs')
const JANELA_MS = 12 * 3600 * 1000

/* o ano do bolão em jogo: o da próxima cerimônia (ou a de hoje, até o fim da janela de apuração) */
function anoEmJogo(agora = Date.now()) {
  const { fechamentoDoBolao } = regras()
  const ano = new Date(agora).getFullYear()
  const fecha = fechamentoDoBolao(ano)
  return fecha && agora <= fecha + JANELA_MS ? ano : ano + 1
}

/* nome e foto de quem chama (o token do Google): é o que aparece no ranking */
const quem = (request) => ({
  nome: String(request.auth.token?.name || 'Alguém').slice(0, 60),
  foto: String(request.auth.token?.picture || '').slice(0, 500) || null,
})

function anoDoPedido(request, HttpsError) {
  const ano = Number(request.data?.ano)
  if (!Number.isInteger(ano) || !regras().fechamentoDoBolao(ano)) throw new HttpsError('invalid-argument', 'Bolão desconhecido.')
  return ano
}

/* a apuração: palpites + vencedores → placar geral, grupos e a posição de cada um */
async function apurar(db, ano, chaveTmdb, montar) {
  const { premioDe, vencedoresDaEdicao, montarRanking, fechamentoDoBolao, RANKING_GERAL } = regras()
  const edicao = await montar(premioDe('oscar'), ano, chaveTmdb)
  const vencedores = edicao ? vencedoresDaEdicao(edicao) : {}
  const snap = await db.collection(`bolao/${ano}/palpites`).get()
  const participantes = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
  const ranking = montarRanking(participantes, vencedores)
  const porUid = new Map(ranking.map((r) => [r.uid, r]))
  const palpitesDe = new Map(participantes.map((p) => [p.uid, p.palpites || {}]))

  const lote = db.bulkWriter()
  lote.set(db.doc(`bolao/${ano}`), {
    ano,
    fechaEm: fechamentoDoBolao(ano),
    apuradoEm: Date.now(),
    participantes: ranking.length,
    apuradas: Object.keys(vencedores).length,
    vencedores,
    ranking: ranking.slice(0, RANKING_GERAL),
  })
  // a posição de cada um (só quem mudou: a cada meia hora, quase ninguém)
  for (const p of participantes) {
    const r = porUid.get(p.uid)
    if (p.pontos !== r.pontos || p.posicao !== r.posicao || p.acertos !== r.acertos) {
      lote.set(db.doc(`bolao/${ano}/palpites/${p.uid}`), { pontos: r.pontos, acertos: r.acertos, posicao: r.posicao }, { merge: true })
    }
  }
  // cada grupo: o placar dos membros, já com os palpites (fechou: dá para ver o de todo mundo)
  const grupos = await db.collection('bolaoGrupos').where('ano', '==', ano).get()
  for (const g of grupos.docs) {
    const membros = g.data().membrosIds || []
    const placar = montarRanking(
      membros.map((uid) => ({ uid, ...(g.data().membros?.[uid] || {}), palpites: palpitesDe.get(uid) || {} })),
      vencedores,
    ).map((r) => ({ ...r, palpites: palpitesDe.get(r.uid) || {} }))
    lote.set(g.ref, { placar, apuradoEm: Date.now() }, { merge: true })
  }
  await lote.close()
  // o ranking e os vencedores vão junto para os avisos do resultado (o admin só recebe o resumo)
  return { participantes: ranking.length, apuradas: Object.keys(vencedores).length, grupos: grupos.size, ranking, vencedores }
}

/*
 * Um aviso no celular para quem está no bolão: cada um sai uma vez só por ano (a marca fica em
 * bolao/{ano}/controle/avisos, gravada ANTES de enviar: uma rodada que cair no meio não repete).
 *   pessoas     [{ uid, … }]
 *   mensagemDe  (pessoa) → { titulo, corpo } | null (null: essa não recebe)
 * Leituras: a marca (1), a inscrição de quem recebe (uma leva só) e os aparelhos dos inscritos.
 */
async function avisar(db, messaging, ano, qual, pessoas, mensagemDe, logger) {
  const marca = db.doc(`bolao/${ano}/controle/avisos`)
  if ((await marca.get()).data()?.[qual]) return { enviados: 0, jaFoi: true }
  await marca.set({ [qual]: Date.now() }, { merge: true })
  const alvos = pessoas.map((p) => ({ p, mensagem: mensagemDe(p) })).filter((a) => a.mensagem)
  if (!alvos.length) return { enviados: 0 }
  const { enviar, aparelhosDoUsuario, soOsTokens } = require('./notificacoes')
  const inscricoes = await db.getAll(...alvos.map((a) => db.doc(`avisosPush/${a.p.uid}`)))
  let enviados = 0
  for (const [i, { p, mensagem }] of alvos.entries()) {
    const inscricao = inscricoes[i].data()
    if (!inscricao || inscricao.ativo === false || inscricao.tipos?.bolao === false) continue
    const tokens = soOsTokens(await aparelhosDoUsuario(db, p.uid))
    enviados += (await enviar(db, messaging, tokens, { ...mensagem, link: `/bolao/${ano}`, tag: `bolao-${ano}-${qual}` }, logger)).enviados
  }
  return { enviados }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { getMessaging } = require('firebase-admin/messaging')
  const { defineSecret } = require('firebase-functions/params')
  const { FieldValue } = require('firebase-admin/firestore')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY')
  const { montar } = require('./premios')

  exports.bolaoSalvar = onCall({ ...REGION_OPTIONS, maxInstances: 10 }, async (request) => {
    const uid = acessoRequired(request)
    const ano = anoDoPedido(request, HttpsError)
    const { situacaoDoBolao, limparPalpites } = regras()
    const situacao = situacaoDoBolao(ano)
    if (situacao === 'fechado') throw new HttpsError('failed-precondition', 'Os palpites fecharam: a cerimônia já começou.')
    if (situacao !== 'aberto') throw new HttpsError('failed-precondition', 'Os palpites abrem quando saírem os indicados.')
    const palpites = limparPalpites(request.data?.palpites)
    // mergeFields, e não merge: o `palpites` vai inteiro (com merge, a categoria desmarcada ficava no
    // banco, porque o Firestore junta os mapas); os grupos e os pontos do documento ficam como estão
    await db.doc(`bolao/${ano}/palpites/${uid}`).set(
      { ...quem(request), palpites, atualizadoEm: Date.now() },
      { mergeFields: ['nome', 'foto', 'palpites', 'atualizadoEm'] },
    )
    return { ok: true, palpites }
  })

  exports.bolaoGrupo = onCall({ ...REGION_OPTIONS, maxInstances: 10 }, async (request) => {
    const uid = acessoRequired(request)
    const ano = anoDoPedido(request, HttpsError)
    const { gerarCodigoGrupo, lerCodigoGrupo, limparNomeGrupo, MAX_MEMBROS, MAX_GRUPOS } = regras()
    const acao = String(request.data?.acao || '')
    const refPalpite = db.doc(`bolao/${ano}/palpites/${uid}`)
    const eu = { ...quem(request), em: Date.now() }

    if (acao === 'criar') {
      const nome = limparNomeGrupo(request.data?.nome)
      if (nome.length < 2) throw new HttpsError('invalid-argument', 'Dê um nome ao grupo.')
      const meus = (await refPalpite.get()).data()?.grupos || []
      if (meus.length >= MAX_GRUPOS) throw new HttpsError('resource-exhausted', `Você já está em ${MAX_GRUPOS} grupos.`)
      for (let tentativa = 0; tentativa < 5; tentativa += 1) {
        const codigo = gerarCodigoGrupo(() => crypto.randomInt(0, 1e9) / 1e9)
        const ref = db.doc(`bolaoGrupos/${codigo}`)
        const criado = await db.runTransaction(async (t) => {
          if ((await t.get(ref)).exists) return false
          t.set(ref, { codigo, ano, nome, dono: uid, criadoEm: Date.now(), membrosIds: [uid], membros: { [uid]: eu } })
          t.set(refPalpite, { ...quem(request), grupos: FieldValue.arrayUnion(codigo) }, { merge: true })
          return true
        })
        if (criado) return { codigo, nome }
      }
      throw new HttpsError('unavailable', 'Não consegui criar agora. Tente de novo.')
    }

    const codigo = lerCodigoGrupo(request.data?.codigo)
    if (!codigo) throw new HttpsError('invalid-argument', 'Código de grupo inválido.')
    const ref = db.doc(`bolaoGrupos/${codigo}`)

    if (acao === 'entrar') {
      return db.runTransaction(async (t) => {
        const [grupo, palpite] = await Promise.all([t.get(ref), t.get(refPalpite)])
        if (!grupo.exists || grupo.data().ano !== ano) throw new HttpsError('not-found', 'Não achei esse grupo.')
        const ids = grupo.data().membrosIds || []
        if (ids.includes(uid)) return { codigo, nome: grupo.data().nome, jaEstava: true }
        if (ids.length >= MAX_MEMBROS) throw new HttpsError('resource-exhausted', `O grupo já tem ${MAX_MEMBROS} pessoas.`)
        if ((palpite.data()?.grupos || []).length >= MAX_GRUPOS) throw new HttpsError('resource-exhausted', `Você já está em ${MAX_GRUPOS} grupos.`)
        t.update(ref, { membrosIds: FieldValue.arrayUnion(uid), [`membros.${uid}`]: eu })
        t.set(refPalpite, { ...quem(request), grupos: FieldValue.arrayUnion(codigo) }, { merge: true })
        return { codigo, nome: grupo.data().nome }
      })
    }

    if (acao === 'sair') {
      await db.runTransaction(async (t) => {
        const grupo = await t.get(ref)
        if (grupo.exists) {
          const restam = (grupo.data().membrosIds || []).filter((x) => x !== uid)
          if (restam.length) t.update(ref, { membrosIds: FieldValue.arrayRemove(uid), [`membros.${uid}`]: FieldValue.delete() })
          else t.delete(ref) // o último a sair apaga o grupo
        }
        t.set(refPalpite, { grupos: FieldValue.arrayRemove(codigo) }, { merge: true })
      })
      return { ok: true }
    }

    throw new HttpsError('invalid-argument', 'Ação desconhecida.')
  })

  exports.bolaoApurar = onSchedule({
    ...REGION_OPTIONS, secrets: [TMDB_KEY], schedule: 'every 30 minutes', timeZone: 'America/Sao_Paulo', timeoutSeconds: 300, memory: '512MiB',
  }, async () => {
    const agora = Date.now()
    const ano = anoEmJogo(agora)
    const { fechamentoDoBolao, LEMBRETE_ANTES_MS, precisaLembrete, mensagemLembrete, mensagemResultado } = regras()
    const fecha = fechamentoDoBolao(ano)
    if (!fecha) return
    try {
      // 2 h antes de fechar: o lembrete para quem não fez as principais
      if (agora >= fecha - LEMBRETE_ANTES_MS && agora < fecha) {
        const snap = await db.collection(`bolao/${ano}/palpites`).get()
        const pessoas = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
        const r = await avisar(db, getMessaging(), ano, 'lembrete', pessoas, (p) => (precisaLembrete(p.palpites) ? mensagemLembrete(p.palpites) : null), logger)
        logger.info('[bolao] lembrete', { ano, ...r })
        return
      }
      if (agora < fecha || agora > fecha + JANELA_MS) return // fora da noite da cerimônia: nada
      const { ranking, vencedores, ...resumo } = await apurar(db, ano, TMDB_KEY.value(), montar)
      logger.info('[bolao] apurado', { ano, ...resumo })
      // o resultado, quando sai o último prêmio da noite (o Melhor Filme)
      if (vencedores.filme) {
        const r = await avisar(db, getMessaging(), ano, 'resultado', ranking, (l) => mensagemResultado(l, ranking.length), logger)
        logger.info('[bolao] resultado avisado', { ano, ...r })
      }
    } catch (erro) {
      logger.error('[bolao] falha na rodada', { ano, erro: erro?.message })
    }
  })

  exports.bolaoApurarAgora = onCall({ ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
    adminRequired(request)
    const ano = anoDoPedido(request, HttpsError)
    if (regras().situacaoDoBolao(ano) !== 'fechado') throw new HttpsError('failed-precondition', 'O bolão ainda está aberto: os palpites são secretos até a cerimônia.')
    const { ranking: _ranking, vencedores: _vencedores, ...resumo } = await apurar(db, ano, TMDB_KEY.value(), montar)
    return resumo
  })
}

module.exports = { registrar, apurar, avisar, anoEmJogo }
