/*
 * Faixa "Em alta, com a voz de…" da Início: os atores em alta na semana (TMDB) e quem dá voz a
 * eles no Brasil (o índice atoresDublados/ do app). Montada uma vez por dia:
 *   1 consulta ao TMDB (trending/person/week) + 1 leitura por ator candidato (até 40) + 1 gravação
 *   indices/atoresEmAlta → { versao: 1, atualizadoEm, dados: JSON }
 *   dados = [[atorId, nome, foto, [[dubladorId, nome, foto, obras, titulo, chave], ...]], ...]
 * Quem entra: atores (não diretores) com pelo menos uma dublagem cadastrada; até 12, na ordem do
 * TMDB. Para cada um, até 2 vozes: as que mais vezes o dublaram (e um título de exemplo).
 * O app lê 1 vez por aparelho por dia (services/firebase/indices.js).
 */
const TMDB_API = 'https://api.themoviedb.org/3'
const CANDIDATOS = 40
const MAX_ATORES = 12
const VOZES_POR_ATOR = 2

const cortar = (v, max) => (v ? String(v).slice(0, max) : null)
const idDaVoz = (d) => String(d?.id || d?.local || '').trim()

/* o documento atoresDublados/{id} → as vozes do ator, da que mais dublou para a que menos */
function vozesDoAtor(dados = {}) {
  const porVoz = new Map()
  const obras = Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})
    .filter((o) => o?.chave && Array.isArray(o.lista))
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || ''))) // título de exemplo: o mais recente
  for (const obra of obras) {
    for (const d of obra.lista) {
      const id = idDaVoz(d)
      if (!id || !d?.nome) continue
      const atual = porVoz.get(id) || { id, nome: cortar(d.nome, 120), foto: d.foto || null, obras: 0, titulo: cortar(obra.titulo, 120), chave: String(obra.chave) }
      atual.obras++
      if (!atual.foto && d.foto) atual.foto = d.foto
      porVoz.set(id, atual)
    }
  }
  return [...porVoz.values()].sort((a, b) => b.obras - a.obras || a.nome.localeCompare(b.nome))
}

/* trending (resultados do TMDB) + docs { [atorId]: dados } → o documento do índice */
function montarAtoresEmAlta(trending = [], docs = {}, agora = Date.now()) {
  const dados = []
  for (const p of trending) {
    if (dados.length >= MAX_ATORES) break
    const vozes = vozesDoAtor(docs[String(p.id)]).slice(0, VOZES_POR_ATOR)
    if (!vozes.length) continue
    dados.push([
      Number(p.id), cortar(p.name, 120), p.profile_path || null,
      vozes.map((v) => [v.id, v.nome, v.foto ? cortar(v.foto, 300) : null, v.obras, v.titulo, v.chave]),
    ])
  }
  return { versao: 1, atualizadoEm: agora, dados: JSON.stringify(dados) }
}

/* só atores (o trending de pessoas também traz diretores), com foto */
const atoresDoTrending = (resultados = []) => resultados
  .filter((p) => p?.id && p.known_for_department === 'Acting' && p.profile_path)
  .slice(0, CANDIDATOS)

async function atualizarAtoresEmAlta(db, chaveTmdb, agora = Date.now()) {
  const r = await fetch(`${TMDB_API}/trending/person/week?api_key=${chaveTmdb}&language=pt-BR`)
  if (!r.ok) throw new Error(`TMDB ${r.status}`)
  const atores = atoresDoTrending((await r.json()).results)
  const docs = {}
  if (atores.length) {
    const lidos = await db.getAll(...atores.map((p) => db.collection('atoresDublados').doc(String(p.id))))
    lidos.forEach((d, i) => { if (d.exists) docs[String(atores[i].id)] = d.data() })
  }
  const indice = montarAtoresEmAlta(atores, docs, agora)
  await db.collection('indices').doc('atoresEmAlta').set(indice)
  return JSON.parse(indice.dados).length
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY')
  const opcoes = { ...REGION_OPTIONS, secrets: [TMDB_KEY] }

  exports.atoresEmAltaDiario = onSchedule({ ...opcoes, schedule: '30 5 * * *', timeZone: 'America/Sao_Paulo' }, async () => {
    try {
      logger.info(`Atores em alta: ${await atualizarAtoresEmAlta(db, TMDB_KEY.value())} com voz cadastrada`)
    } catch (erro) {
      logger.error(`Atores em alta falhou (${erro.message})`)
    }
  })

  // admin: gerar agora (sem esperar o dia seguinte ao deploy)
  exports.atoresEmAltaAgora = onCall(opcoes, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    return { atores: await atualizarAtoresEmAlta(db, TMDB_KEY.value()) }
  })
}

module.exports = { registrar, vozesDoAtor, montarAtoresEmAlta, atoresDoTrending }
