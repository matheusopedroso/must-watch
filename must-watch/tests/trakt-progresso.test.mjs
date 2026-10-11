import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  agruparProgresso, aplicarTerminados, agruparHistorico, chaveEpisodio, QUASE_FIM,
} = require('../functions/traktHistorico.js')

const ms = (iso) => Date.parse(iso)

const pausadoFilme = (id, progress, paused_at) => ({
  type: 'movie', progress, paused_at, movie: { title: `Filme ${id}`, year: 2020, ids: { tmdb: id } },
})
const pausadoEpisodio = (serieId, season, number, progress, paused_at) => ({
  type: 'episode', progress, paused_at,
  show: { title: `Série ${serieId}`, year: 2019, ids: { tmdb: serieId } },
  episode: { season, number },
})

test('progresso: filme e episódio na mesma resposta viram o mesmo mapa', () => {
  const { emProgresso: r, terminados } = agruparProgresso([
    pausadoFilme(438631, 42.7, '2026-10-10T01:00:00.000Z'),
    pausadoEpisodio(110492, 2, 7, 68.2, '2026-10-09T23:00:00.000Z'),
  ])
  assert.deepEqual(r['filme:438631'], {
    progresso: 43, pausadoEm: ms('2026-10-10T01:00:00.000Z'), tipo: 'filme', id: 438631, terminado: false,
  })
  assert.deepEqual(r['serie:110492'], {
    progresso: 68, pausadoEm: ms('2026-10-09T23:00:00.000Z'), tipo: 'serie', id: 110492,
    temporada: 2, episodio: 7, terminado: false,
  })
  assert.deepEqual(terminados, [], 'nada perto do fim')
})

test('progresso: a chave do episódio é a da SÉRIE, e vale o mais recente', () => {
  // a faixa mostra um card por série: dois episódios pausados não podem virar dois cards
  const { emProgresso: r } = agruparProgresso([
    pausadoEpisodio(50, 1, 2, 10, '2026-01-01T00:00:00.000Z'),
    pausadoEpisodio(50, 3, 9, 90, '2026-05-05T00:00:00.000Z'),
  ])
  assert.equal(Object.keys(r).length, 1)
  assert.equal(r['serie:50'].temporada, 3)
  assert.equal(r['serie:50'].episodio, 9)
  assert.equal(r['serie:50'].progresso, 90)
})

test('progresso: 0%, sem data ou sem id do TMDB não entra', () => {
  const { emProgresso: r } = agruparProgresso([
    pausadoFilme(1, 0, '2026-01-01T00:00:00.000Z'),
    pausadoFilme(2, 50, null),
    { type: 'movie', progress: 50, paused_at: '2026-01-01T00:00:00.000Z', movie: { ids: {} } },
    { type: 'episode', progress: 50, paused_at: '2026-01-01T00:00:00.000Z', show: { ids: { tmdb: 9 } }, episode: { season: 1 } },
  ])
  assert.deepEqual(r, {})
})

test('progresso: resposta vazia ou nula devolve mapa vazio', () => {
  assert.deepEqual(agruparProgresso([]).emProgresso, {})
  assert.deepEqual(agruparProgresso(null).emProgresso, {})
})

test(`quase no fim (>= ${QUASE_FIM}%): vira terminado, não progresso`, () => {
  const { emProgresso: r, terminados } = agruparProgresso([
    pausadoFilme(7, 96, '2026-10-09T22:00:00.000Z'),
    pausadoEpisodio(50, 2, 4, 99.6, '2026-10-09T21:00:00.000Z'),
    pausadoFilme(8, 94.9, '2026-10-09T20:00:00.000Z'), // logo abaixo do corte: continua em progresso
  ])
  assert.equal(r['filme:7'].terminado, true)
  assert.equal(r['serie:50'].terminado, true)
  assert.equal(r['filme:8'].terminado, false, '94,9% ainda é "pela metade"')
  assert.equal(terminados.length, 2)
  assert.deepEqual(terminados.map((t) => t.tipo).sort(), ['filme', 'serie'])
})

test('terminado entra no histórico pelo mesmo caminho das reproduções', () => {
  const agrupado = agruparHistorico([])
  const { terminados } = agruparProgresso([
    pausadoFilme(7, 97, '2026-10-09T22:00:00.000Z'),
    pausadoEpisodio(50, 2, 4, 98, '2026-10-09T21:00:00.000Z'),
  ])
  const aplicados = aplicarTerminados(agrupado, terminados)

  assert.equal(aplicados, 2)
  assert.equal(agrupado.filmes.get(7).quando, ms('2026-10-09T22:00:00.000Z'))
  assert.equal(agrupado.filmes.get(7).titulo, 'Filme 7')
  assert.equal(agrupado.episodios.get(chaveEpisodio(50, 2, 4)), ms('2026-10-09T21:00:00.000Z'))
  assert.equal(agrupado.series.get(50).quando, ms('2026-10-09T21:00:00.000Z'), 'a série acompanha o episódio')
})

test('terminado nunca faz a data andar para trás', () => {
  // já visto ontem de verdade; um playback velho de 97% não pode reescrever isso
  const agrupado = agruparHistorico([{
    type: 'movie', watched_at: '2026-10-09T23:00:00.000Z',
    movie: { title: 'Visto depois', year: 2020, ids: { tmdb: 7 } },
  }])
  const { terminados } = agruparProgresso([pausadoFilme(7, 97, '2024-01-01T00:00:00.000Z')])
  const aplicados = aplicarTerminados(agrupado, terminados)

  assert.equal(aplicados, 0)
  assert.equal(agrupado.filmes.get(7).quando, ms('2026-10-09T23:00:00.000Z'))
  assert.equal(agrupado.filmes.get(7).titulo, 'Visto depois')
})

test('aplicarTerminados aceita lista vazia ou ausente', () => {
  const agrupado = agruparHistorico([])
  assert.equal(aplicarTerminados(agrupado, []), 0)
  assert.equal(aplicarTerminados(agrupado, undefined), 0)
})

/* ── assinatura do "parei no meio" (para não regravar o playback à toa) ── */
const { assinaturaProgresso } = require('../functions/traktHistorico.js')

const umProgresso = () => ({
  'filme:1': { tipo: 'filme', id: 1, progresso: 42.5, pausadoEm: 1000 },
  'serie:2': { tipo: 'serie', id: 2, progresso: 10, pausadoEm: 2000, temporada: 1, episodio: 3 },
})

test('assinatura: mesmo conteúdo, mesma assinatura', () => {
  assert.equal(assinaturaProgresso(umProgresso()), assinaturaProgresso(umProgresso()))
})

test('assinatura: a ordem das chaves não conta (o Trakt não garante ordem)', () => {
  const a = umProgresso()
  const b = { 'serie:2': a['serie:2'], 'filme:1': a['filme:1'] }
  assert.equal(assinaturaProgresso(a), assinaturaProgresso(b))
})

test('assinatura: qualquer mudança que importa muda a assinatura', () => {
  const base = assinaturaProgresso(umProgresso())
  const mexido = (f) => { const p = umProgresso(); f(p); return assinaturaProgresso(p) }
  assert.notEqual(base, mexido((p) => { p['filme:1'].progresso = 43 }), 'avançou no filme')
  assert.notEqual(base, mexido((p) => { p['filme:1'].pausadoEm = 1001 }), 'pausou de novo')
  assert.notEqual(base, mexido((p) => { p['serie:2'].episodio = 4 }), 'outro episódio')
  assert.notEqual(base, mexido((p) => { delete p['filme:1'] }), 'terminou o filme')
  assert.notEqual(base, mexido((p) => { p['filme:9'] = { progresso: 5, pausadoEm: 9 } }), 'começou outro')
})

test('assinatura: lista vazia tem assinatura própria, e não some', () => {
  assert.equal(assinaturaProgresso({}), 'vazio')
  assert.equal(assinaturaProgresso(null), 'vazio')
  assert.notEqual(assinaturaProgresso({}), assinaturaProgresso(umProgresso()))
})

test('assinatura: é curta o bastante para caber no documento de integração', () => {
  const muitos = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [
    `serie:${i}`, { progresso: i / 10, pausadoEm: 1000 + i, temporada: 1, episodio: i },
  ]))
  assert.ok(assinaturaProgresso(muitos).length < 40, assinaturaProgresso(muitos))
})

test('assinatura: progressos diferentes não colidem num punhado de casos reais', () => {
  const vistas = new Set()
  for (let i = 0; i < 200; i += 1) {
    vistas.add(assinaturaProgresso({ 'filme:1': { progresso: i, pausadoEm: 1000 } }))
  }
  assert.equal(vistas.size, 200)
})
