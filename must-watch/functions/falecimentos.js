/*
 * Falecimentos pelo Wikidata: toda segunda de manhã, confere no Wikidata (P570, data de morte)
 * as pessoas que têm o código guardado (pessoas/{id}.wikidata, gravado em "Completar dubladores").
 *
 * Para não marcar uma pessoa viva por engano (código de um homônimo), só marca sozinho quando o
 * Wikidata confirma que é a mesma pessoa: o código do TMDB igual ao do app (P4985) ou, para quem
 * não tem TMDB, o nome igual e a ocupação de dublador. Sem essa confirmação, só avisa o admin.
 * Marcar = situação "falecido" e a data de falecimento (se faltava), com a origem "wikidata";
 * anota no Registro de ações e manda um aviso ao admin (avisosAdmin.js, tipo "falecimentos").
 *
 * Custo por semana: 1 leitura por pessoa com o código + 1 gravação por falecimento novo.
 * O Wikidata é consultado de 50 em 50 (grátis; pede um User-Agent que diga quem chama).
 */
const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const USER_AGENT = 'MustWatch/1.0 (https://mustwatch.com.br; falecimentos de dubladores)'
const DUBLADOR = 'Q2405480'
const LOTE = 50

const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const valores = (ent, prop) => (ent?.claims?.[prop] || []).map((c) => c?.mainsnak?.datavalue?.value).filter((v) => v != null)

/* "+1966-04-05T00:00:00Z" com precisão de dia → "1966-04-05"; só o ano ou o mês: o primeiro dia não serve (null) */
function dataDeMorte(ent) {
  const v = valores(ent, 'P570')[0]
  if (!v?.time) return { morreu: false, data: null }
  const m = String(v.time).match(/^\+?(\d{4})-(\d{2})-(\d{2})/)
  const data = m && Number(v.precision) >= 11 && m[2] !== '00' && m[3] !== '00' ? `${m[1]}-${m[2]}-${m[3]}` : null
  return { morreu: true, data }
}

/* é a mesma pessoa? o código do TMDB igual; sem TMDB, o nome igual e dublador */
function mesmaPessoa(pessoaId, complemento = {}, ent) {
  if (/^\d+$/.test(String(pessoaId))) return valores(ent, 'P4985').map(String).includes(String(pessoaId))
  const nomes = [...Object.values(ent?.labels || {}).map((l) => l?.value), ...Object.values(ent?.aliases || {}).flat().map((a) => a?.value)].map(normal)
  const dublador = valores(ent, 'P106').some((v) => v?.id === DUBLADOR)
  return dublador && Boolean(complemento.nome) && nomes.includes(normal(complemento.nome))
}

/*
 * → { acao: 'marcar' | 'avisar' | 'nada', data }
 *   nada: não morreu no Wikidata, ou o app já sabe (situação falecido)
 */
function decidirFalecimento(pessoaId, complemento = {}, ent) {
  const { morreu, data } = dataDeMorte(ent)
  if (!morreu || complemento.situacao === 'falecido') return { acao: 'nada', data: null }
  return { acao: mesmaPessoa(pessoaId, complemento, ent) ? 'marcar' : 'avisar', data }
}

/* o que gravar em pessoas/{id} para marcar (merge) */
function gravacaoDoFalecimento(complemento = {}, data, agora = Date.now()) {
  const valor = { situacao: 'falecido', origens: { situacao: 'wikidata' }, atualizadoEm: agora }
  if (data && !complemento.falecimento) {
    valor.falecimento = data
    valor.origens.falecimento = 'wikidata'
  }
  return valor
}

/* o aviso ao admin: um por rodada, com quem foi marcado e quem precisa de conferência */
function mensagemDosFalecimentos(marcados = [], conferir = []) {
  if (!marcados.length && !conferir.length) return null
  const nomes = (lista) => lista.slice(0, 3).map((p) => p.nome).join(', ') + (lista.length > 3 ? ` e mais ${lista.length - 3}` : '')
  const partes = []
  if (marcados.length) partes.push(`${marcados.length === 1 ? 'Marcado' : 'Marcados'} como falecido: ${nomes(marcados)}.`)
  if (conferir.length) partes.push(`Para conferir: ${nomes(conferir)}.`)
  const primeiro = marcados[0] || conferir[0]
  return {
    titulo: 'Falecimentos no Wikidata',
    corpo: partes.join(' '),
    link: marcados.length + conferir.length === 1 ? `/ator/${encodeURIComponent(primeiro.id)}` : '/admin/registro',
    tag: 'admin-falecimentos',
  }
}

async function entidades(ids) {
  const url = new URL(WIKIDATA)
  Object.entries({ action: 'wbgetentities', format: 'json', ids: ids.join('|'), props: 'claims|labels|aliases', languages: 'pt|pt-br|en' })
    .forEach(([k, v]) => url.searchParams.set(k, v))
  const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } })
  if (!r.ok) throw new Error(`Wikidata ${r.status}`)
  return (await r.json())?.entities || {}
}

async function conferirFalecimentos(db, { gravar = true, agora = Date.now() } = {}) {
  const snap = await db.collection('pessoas').where('wikidata', '>=', 'Q').get()
  const pessoas = snap.docs.map((d) => ({ id: d.id, dados: d.data() || {} }))
    .filter((p) => /^Q\d+$/.test(String(p.dados.wikidata || '')) && p.dados.situacao !== 'falecido')
  const marcados = []
  const conferir = []
  for (let i = 0; i < pessoas.length; i += LOTE) {
    const lote = pessoas.slice(i, i + LOTE)
    const achadas = await entidades(lote.map((p) => p.dados.wikidata))
    for (const p of lote) {
      const ent = achadas[p.dados.wikidata]
      if (!ent || ent.missing !== undefined) continue
      const { acao, data } = decidirFalecimento(p.id, p.dados, ent)
      if (acao === 'nada') continue
      const nome = p.dados.nome || ent.labels?.pt?.value || ent.labels?.en?.value || p.id
      if (acao === 'avisar') { conferir.push({ id: p.id, nome }); continue }
      marcados.push({ id: p.id, nome, data })
      if (!gravar) continue
      await db.collection('pessoas').doc(p.id).set(gravacaoDoFalecimento(p.dados, data, agora), { merge: true })
      await db.collection('registroAdmin').add({
        acao: 'falecimento-wikidata', colecao: 'pessoas', alvoId: p.id, rotulo: String(nome).slice(0, 120),
        detalhe: `Wikidata ${p.dados.wikidata}${data ? ` · ${data}` : ''}`, uid: 'rotina', em: agora,
      })
    }
  }
  return { conferidas: pessoas.length, marcados, conferir }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')
  const { aparelhosDoUsuario, enviar, soOsTokens } = require('./notificacoes')
  const { quemRecebe } = require('./avisosAdmin')

  async function avisarAdmin(resultado) {
    const mensagem = mensagemDosFalecimentos(resultado.marcados, resultado.conferir)
    if (!mensagem) return
    const prefs = await db.collection('admin').doc('avisos').get()
    for (const uid of quemRecebe(prefs.exists ? prefs.data() : {}, 'falecimentos')) {
      try {
        await enviar(db, getMessaging(), soOsTokens(await aparelhosDoUsuario(db, uid)), { ...mensagem, imagem: null }, logger)
      } catch (erro) {
        logger.warn(`Aviso de falecimentos falhou: ${erro.message}`)
      }
    }
  }

  // segunda, 8h (horário de São Paulo)
  exports.falecimentosSemanal = onSchedule({ ...REGION_OPTIONS, schedule: '0 8 * * 1', timeZone: 'America/Sao_Paulo', timeoutSeconds: 300 }, async () => {
    try {
      const r = await conferirFalecimentos(db)
      logger.info(`Falecimentos: ${r.conferidas} conferidas, ${r.marcados.length} marcadas, ${r.conferir.length} para conferir`)
      await avisarAdmin(r)
    } catch (erro) {
      logger.error(`Falecimentos falhou (${erro.message})`)
    }
  })

  // admin: { gravar: false } só mostra o que faria; { gravar: true } marca na hora
  exports.falecimentosAgora = onCall({ ...REGION_OPTIONS, timeoutSeconds: 300 }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const r = await conferirFalecimentos(db, { gravar: request.data?.gravar === true })
    if (request.data?.gravar === true) await avisarAdmin(r)
    return r
  })
}

module.exports = { registrar, decidirFalecimento, mesmaPessoa, dataDeMorte, gravacaoDoFalecimento, mensagemDosFalecimentos }
