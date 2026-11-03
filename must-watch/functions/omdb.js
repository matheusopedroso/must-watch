/*
 * Notas externas (OMDb): IMDb, Rotten Tomatoes, Metacritic e resumo de prêmios.
 * A chave fica aqui (segredo OMDB_KEY), nunca no navegador. Cache em
 * notas/{imdbId}: cada título consulta o OMDb no máximo 1×/semana, não importa
 * quantas pessoas o abram. Sem nota no OMDb também vai para o cache (1 dia).
 * Se o OMDb falhar, devolve o que estiver no cache, mesmo vencido.
 * Registrado pelo index.js (registrar), com o Firestore e a chave OMDB_KEY (a mesma das notas
 * de cada episódio, notasEpisodios.js).
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { acessoRequired } = require('./comum')

const CACHE_NOTAS_MS = 7 * 24 * 60 * 60 * 1000
const CACHE_SEM_NOTA_MS = 24 * 60 * 60 * 1000

function lerNotasOmdb(o) {
  const valor = (v) => (v && v !== 'N/A' ? String(v) : null)
  const fonte = (nome) => valor((o.Ratings || []).find((r) => r.Source === nome)?.Value)
  const votos = Number(String(o.imdbVotes || '').replace(/[^\d]/g, '')) || null
  const rt = fonte('Rotten Tomatoes') // "87%"
  const meta = fonte('Metacritic') // "74/100"
  return {
    imdb: valor(o.imdbRating),
    votosImdb: votos,
    rottenTomatoes: rt ? Number(rt.replace('%', '')) || null : null,
    metacritic: meta ? Number(meta.split('/')[0]) || null : null,
    premios: valor(o.Awards),
  }
}

const respostaNotas = (dados) => ({
  imdb: dados.imdb || null,
  votosImdb: dados.votosImdb || null,
  rottenTomatoes: dados.rottenTomatoes ?? null,
  metacritic: dados.metacritic ?? null,
  premios: dados.premios || null,
})

function registrar(exports, { db, REGION_OPTIONS, OMDB_KEY }) {
  exports.notasOmdb = onCall({ ...REGION_OPTIONS, secrets: [OMDB_KEY] }, async (request) => {
    acessoRequired(request)
    const imdbId = String(request.data?.imdbId || '').trim()
    if (!/^tt\d{5,10}$/.test(imdbId)) throw new HttpsError('invalid-argument', 'Código do IMDb inválido.')

    const ref = db.collection('notas').doc(imdbId)
    const snap = await ref.get()
    const salvo = snap.exists ? snap.data() : null
    const validade = salvo?.semNota ? CACHE_SEM_NOTA_MS : CACHE_NOTAS_MS
    if (salvo && Date.now() - Number(salvo.atualizadoEm || 0) < validade) return respostaNotas(salvo)

    try {
      const r = await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${OMDB_KEY.value()}`)
      const o = await r.json()
      if (!r.ok || o.Response === 'False') {
        // título sem cadastro no OMDb: guarda isso por 1 dia para não perguntar de novo
        if (/not found|incorrect imdb id/i.test(String(o?.Error || ''))) {
          await ref.set({ semNota: true, atualizadoEm: Date.now() })
          return respostaNotas({})
        }
        throw new Error(o?.Error || `OMDb ${r.status}`)
      }
      const dados = lerNotasOmdb(o)
      await ref.set({ ...dados, atualizadoEm: Date.now() })
      return respostaNotas(dados)
    } catch (erro) {
      console.warn('[notasOmdb]', imdbId, erro?.message || erro)
      if (salvo) return respostaNotas(salvo) // vencido, mas melhor que nada
      return respostaNotas({})
    }
  })
}

module.exports = { registrar, lerNotasOmdb }
