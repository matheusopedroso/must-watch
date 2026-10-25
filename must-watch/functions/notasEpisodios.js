/*
 * Notas do IMDb de cada episódio de uma série (o "Notas dos episódios" da página do título, aba
 * IMDb): o OMDb devolve uma temporada inteira por consulta (?i=<imdb da série>&Season=N), com a
 * nota de cada episódio. A chave é a mesma das notas dos títulos (segredo OMDB_KEY).
 *
 * É recurso do plano pago ('notasImdbEpisodios'): a trava é AQUI, não no app — quem diz o plano é a
 * claim do token (admin vale como o melhor plano) e quem diz se o plano libera é a matriz do admin
 * (indices/planos → recursos.notasImdbEpisodios); sem a linha na matriz, só os planos pagos.
 *
 * Custo: cache em notasEpisodios/{imdbId} (só a função lê e grava; o Firestore nega o resto por
 * padrão). Cada série consulta o OMDb no máximo 1×/semana, uma consulta por temporada, e só as
 * temporadas que faltam. O OMDb grátis dá 1.000 consultas por dia.
 */
const SEMANA = 7 * 24 * 60 * 60 * 1000
const MAX_TEMPORADAS = 40
const AO_MESMO_TEMPO = 6
const RECURSO = 'notasImdbEpisodios'

const imdbValido = (id) => /^tt\d{5,10}$/.test(String(id || ''))

/* a resposta de uma temporada do OMDb → [{ e, n, d, t }] (episódio, nota, data, nome) */
function lerTemporadaOmdb(o) {
  if (!o || o.Response === 'False' || !Array.isArray(o.Episodes)) return []
  const valor = (v) => (v && v !== 'N/A' ? String(v) : '')
  return o.Episodes
    .map((ep) => ({
      e: Number(ep.Episode) || 0,
      n: Number(valor(ep.imdbRating)) || null,
      d: /^\d{4}-\d{2}-\d{2}$/.test(valor(ep.Released)) ? ep.Released : null,
      t: valor(ep.Title).slice(0, 120),
    }))
    .filter((ep) => ep.e > 0)
    .sort((a, b) => a.e - b.e)
}

/* o cache → o formato do app (o mesmo das notas do TMDB, services/tmdb/series.js), sem votos */
const respostaDe = (temporadas, numeros) => numeros.map((numero) => ({
  numero,
  episodios: (temporadas[String(numero)] || []).map((ep) => ({ numero: ep.e, nome: ep.t || '', nota: ep.n, data: ep.d, votos: null })),
}))

/* a matriz do admin libera o recurso para este plano? (cache de 5 min na instância) */
let matriz = { em: 0, recursos: null }
async function planoLibera(db, plano) {
  if (!matriz.recursos || Date.now() - matriz.em > 5 * 60_000) {
    let recursos = {}
    try {
      const snap = await db.collection('indices').doc('planos').get()
      recursos = (snap.exists && snap.data()?.recursos) || {}
    } catch {
      // sem o documento: vale o padrão abaixo
    }
    matriz = { em: Date.now(), recursos }
  }
  const linha = matriz.recursos?.[RECURSO]?.[plano]
  return typeof linha === 'boolean' ? linha : plano !== 'gratis'
}

function registrar(exports, { db, REGION_OPTIONS, OMDB_KEY }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { temAcesso } = require('./acesso')
  const { planoDoPedido } = require('./planos')

  exports.notasImdbEpisodios = onCall({ ...REGION_OPTIONS, secrets: [OMDB_KEY] }, async (request) => {
    if (!request.auth?.uid || !temAcesso(request.auth.token)) throw new HttpsError('permission-denied', 'Sem acesso ao Must Watch.')
    if (!(await planoLibera(db, planoDoPedido(request)))) {
      throw new HttpsError('permission-denied', 'As notas do IMDb por episódio são do plano pago.')
    }
    const imdbId = String(request.data?.imdbId || '').trim()
    if (!imdbValido(imdbId)) throw new HttpsError('invalid-argument', 'Código do IMDb inválido.')
    const numeros = [...new Set((Array.isArray(request.data?.temporadas) ? request.data.temporadas : [])
      .map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 200))].sort((a, b) => a - b).slice(0, MAX_TEMPORADAS)
    if (!numeros.length) return []

    const ref = db.collection('notasEpisodios').doc(imdbId)
    const salvo = (await ref.get()).data() || null
    const emDia = salvo && Date.now() - Number(salvo.atualizadoEm || 0) < SEMANA
    const temporadas = emDia ? { ...(salvo.temporadas || {}) } : {}
    const faltam = numeros.filter((n) => !(String(n) in temporadas))
    if (!faltam.length) return respostaDe(temporadas, numeros)

    // as temporadas que faltam, algumas por vez (a que falhar não entra: é pedida de novo na próxima)
    for (let i = 0; i < faltam.length; i += AO_MESMO_TEMPO) {
      await Promise.all(faltam.slice(i, i + AO_MESMO_TEMPO).map(async (n) => {
        try {
          const r = await fetch(`https://www.omdbapi.com/?i=${imdbId}&Season=${n}&apikey=${OMDB_KEY.value()}`)
          const o = await r.json()
          if (!r.ok) throw new Error(`OMDb ${r.status}`)
          temporadas[String(n)] = lerTemporadaOmdb(o)
        } catch (erro) {
          console.warn('[notasImdbEpisodios]', imdbId, n, erro?.message || erro)
        }
      }))
    }
    // a semana conta da primeira busca: completar temporadas no meio dela não adia a renovação
    await ref.set({ temporadas, atualizadoEm: emDia ? Number(salvo.atualizadoEm) : Date.now() })
    // o que faltou e não veio: o cache vencido, se houver, é melhor que nada
    for (const n of numeros) if (!(String(n) in temporadas) && salvo?.temporadas?.[String(n)]) temporadas[String(n)] = salvo.temporadas[String(n)]
    return respostaDe(temporadas, numeros)
  })
}

module.exports = { registrar, lerTemporadaOmdb, respostaDe }
