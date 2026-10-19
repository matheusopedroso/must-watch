/* Aba Novidades do título: vídeos, temporadas, estreias e dublagem (utils/novidadesTitulo.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { datasDaDublagem, lancamentosNaRegiao, novidadesDoTitulo, quandoFoi, videosComData } from '@/utils/novidadesTitulo'

const agora = new Date(2026, 9, 19, 10).getTime()
const DIA = 86_400_000
const iso = (dias) => { const d = new Date(agora + dias * DIA); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('quandoFoi: hoje, ontem, amanhã, dias, meses', () => {
  assert.deepEqual([0, -1, 1, -3, 12, -45, 200].map(quandoFoi), ['hoje', 'ontem', 'amanhã', 'há 3 dias', 'em 12 dias', 'há 1 mês', 'em 6 meses'])
})

test('do TMDB: vídeos com data (só YouTube, trailer/teaser/clipe) e lançamentos no Brasil', () => {
  const v = videosComData([
    { site: 'YouTube', key: 'a', type: 'Trailer', published_at: '2026-10-01T15:00:00.000Z', iso_639_1: 'pt', name: 'Trailer Dublado' },
    { site: 'Vimeo', key: 'b', type: 'Trailer', published_at: '2026-10-02' },
    { site: 'YouTube', key: 'c', type: 'Featurette', published_at: '2026-10-03' },
    { site: 'YouTube', key: 'd', type: 'Teaser', published_at: '2026-10-05', iso_639_1: 'en', name: 'Teaser' },
  ])
  assert.deepEqual(v.map((x) => [x.chave, x.tipo, x.publicado]), [['d', 'teaser', '2026-10-05'], ['a', 'trailer', '2026-10-01']])
  const l = lancamentosNaRegiao({ results: [{ iso_3166_1: 'BR', release_dates: [{ type: 4, release_date: '2026-11-20T00:00:00Z' }, { type: 3, release_date: '2026-09-10T00:00:00Z' }, { type: 2, release_date: '2026-09-05T00:00:00Z' }] }] })
  assert.deepEqual(l, [{ tipo: 'cinema', data: '2026-09-05' }, { tipo: 'digital', data: '2026-11-20' }])
  assert.deepEqual(lancamentosNaRegiao(null), [])
})

test('série: o que vem primeiro (mais perto), depois o que aconteceu (mais novo); fora da janela some', () => {
  const midia = {
    tipo: 'serie', status: 'Returning Series',
    videos: [
      { chave: 'v1', nome: 'Trailer Temporada 3', tipo: 'trailer', idioma: 'en', publicado: iso(-5) },
      { chave: 'v2', nome: 'Outro trailer', tipo: 'trailer', idioma: 'en', publicado: iso(-8) }, // mesmo tipo e versão: fica só o mais novo
      { chave: 'v3', nome: 'Trailer Dublado', tipo: 'trailer', idioma: 'pt', publicado: iso(-2) },
      { chave: 'v4', nome: 'Antigo', tipo: 'teaser', idioma: 'en', publicado: iso(-400) },
    ],
    temporadasDetalhes: [
      { numero: 1, episodios: 8, estreia: iso(-700) },
      { numero: 2, episodios: 10, estreia: iso(-30) },
      { numero: 3, episodios: 0, estreia: iso(40) },
    ],
    proximoEpisodio: { temporada: 2, episodio: 6, nome: 'O retorno', data: iso(3) },
  }
  const n = novidadesDoTitulo({ midia, agora })
  assert.deepEqual(n.map((x) => x.id), ['proximo', 'temporada:3', 'video:v3', 'video:v1', 'temporada:2'])
  assert.equal(n[0].titulo, 'Próximo episódio: T2 · E6')
  assert.equal(n[0].quando, 'em 3 dias')
  assert.equal(n[1].titulo, 'Temporada 3 estreia')
  assert.match(n[1].quando, /^\d{1,2} de [a-z]{3}\.?$/) // mais de uma semana: a data exata
  assert.equal(n[2].titulo, 'Trailer dublado')
  assert.equal(n[3].titulo, 'Trailer original')
  assert.equal(n[4].titulo, 'Estreou a temporada 2')
  assert.equal(n[4].detalhe, '10 episódios')
  // a estreia da temporada não repete como "próximo episódio"
  const estreia = novidadesDoTitulo({ midia: { tipo: 'serie', proximoEpisodio: { temporada: 3, episodio: 1, data: iso(40) }, temporadasDetalhes: [{ numero: 3, estreia: iso(40) }] }, agora })
  assert.deepEqual(estreia.map((x) => x.id), ['temporada:3'])
  // série que terminou
  const fim = novidadesDoTitulo({ midia: { tipo: 'serie', status: 'Canceled', ultimoEpisodio: { temporada: 2, episodio: 8, data: iso(-10) } }, agora })
  assert.equal(fim[0].titulo, 'A série foi cancelada')
})

test('filme: cinema e digital, no passado e no futuro', () => {
  const n = novidadesDoTitulo({ midia: { tipo: 'filme', lancamentosBr: [{ tipo: 'cinema', data: iso(-20) }, { tipo: 'digital', data: iso(15) }] }, agora })
  assert.deepEqual(n.map((x) => x.titulo), ['Chega ao digital', 'Estreou nos cinemas'])
})

test('dublagem: chegou ao app há pouco, ou foi atualizada; ficha antiga e parada não aparece', () => {
  const ator = (dias, n = 1) => ({ lista: Array.from({ length: n }, () => ({ nome: 'X' })), atualizadoEm: agora + dias * DIA })
  assert.deepEqual(datasDaDublagem({ a: ator(-10), b: ator(-3), c: { lista: [], atualizadoEm: agora } }), { primeira: agora - 10 * DIA, ultima: agora - 3 * DIA, vozes: 2 })
  const chegou = novidadesDoTitulo({ midia: { tipo: 'filme' }, atores: { a: ator(-10), b: ator(-3) }, agora })
  assert.equal(chegou[0].titulo, 'A dublagem chegou ao Must Watch')
  assert.equal(chegou[0].detalhe, '2 personagens com voz')
  assert.equal(chegou[0].quando, 'há 10 dias')
  const atualizada = novidadesDoTitulo({ midia: { tipo: 'filme' }, atores: { a: ator(-300), b: ator(-4) }, agora })
  assert.equal(atualizada[0].titulo, 'A ficha de dublagem foi atualizada')
  assert.equal(novidadesDoTitulo({ midia: { tipo: 'filme' }, atores: { a: ator(-300) }, agora }).length, 0)
  assert.deepEqual(novidadesDoTitulo({ midia: null }), [])
})
