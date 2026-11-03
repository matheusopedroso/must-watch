/* functions/index.js dividido: trakt.js, dublagemWiki.js, acessoConta.js e omdb.js (os nomes não mudam) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ler = (arquivo) => readFileSync(new URL(`../functions/${arquivo}`, import.meta.url), 'utf8')

test('cada função continua com o mesmo nome, no módulo novo, registrada pelo index.js', () => {
  const index = ler('index.js')
  const modulos = {
    'trakt.js': ['traktAuthStart', 'traktOAuthCallback', 'traktStatus', 'traktSync', 'traktDiagnostico', 'traktSetWatched', 'traktDisconnect'],
    'dublagemWiki.js': ['dublagemWiki'],
    'acessoConta.js': ['resgatarConvite', 'definirPlano'],
    'omdb.js': ['notasOmdb'],
  }
  for (const [arquivo, nomes] of Object.entries(modulos)) {
    const texto = ler(arquivo)
    for (const nome of nomes) {
      assert.match(texto, new RegExp(`exports\\.${nome} = on(Call|Request)\\(`), `${nome} em ${arquivo}`)
      assert.doesNotMatch(index, new RegExp(`exports\\.${nome} =`), `${nome} saiu do index.js`)
    }
    assert.match(index, new RegExp(`require\\('\\./${arquivo.replace('.js', '')}'\\)\\.registrar\\(exports`))
  }
  // o index.js só inicializa e registra
  assert.doesNotMatch(index, /exports\.\w+ = on/)
})

test('as guardas ficam num lugar só (comum.js)', () => {
  const { authRequired, acessoRequired, REGION_OPTIONS } = require('../functions/comum.js')
  assert.deepEqual(REGION_OPTIONS, { region: 'southamerica-east1' })
  assert.throws(() => authRequired({}), /autenticado/)
  assert.equal(authRequired({ auth: { uid: 'u1', token: {} } }), 'u1')
  assert.throws(() => acessoRequired({ auth: { uid: 'u1', token: {} } }), /acesso/)
  assert.equal(acessoRequired({ auth: { uid: 'u1', token: { testador: true } } }), 'u1')
  for (const arquivo of ['trakt.js', 'dublagemWiki.js', 'acessoConta.js', 'omdb.js']) {
    assert.doesNotMatch(ler(arquivo), /function (authRequired|acessoRequired)/, arquivo)
  }
})

test('notas do OMDb: lê IMDb, votos, Rotten Tomatoes, Metacritic e prêmios', () => {
  const { lerNotasOmdb } = require('../functions/omdb.js')
  assert.deepEqual(lerNotasOmdb({
    imdbRating: '7.9', imdbVotes: '123,456', Awards: 'Won 1 Oscar.',
    Ratings: [{ Source: 'Rotten Tomatoes', Value: '87%' }, { Source: 'Metacritic', Value: '74/100' }],
  }), { imdb: '7.9', votosImdb: 123456, rottenTomatoes: 87, metacritic: 74, premios: 'Won 1 Oscar.' })
  assert.deepEqual(lerNotasOmdb({ imdbRating: 'N/A', imdbVotes: 'N/A', Awards: 'N/A' }), { imdb: null, votosImdb: null, rottenTomatoes: null, metacritic: null, premios: null })
})
