import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  lerGradePluto, programasDoTitulo, normalizarTituloPluto, linkCanalPluto, noAr, slugDoCanalPluto, filmesNoAr,
  exibicaoDoTitulo, quandoPassaPluto, mostrarFaixaPluto, listaCanaisFixos,
} from '@/utils/pluto'

const require = createRequire(import.meta.url)
const { montarGrade } = require('../functions/pluto.js')

const AGORA = Date.parse('2026-10-07T20:10:00Z')
const api = [
  { _id: 'c1', number: 32384, name: 'Pluto TV Filmes', slug: 'filmes', colorLogoPNG: { path: 'https://images.pluto.tv/c1/logo.png?w=1' }, timelines: [
    { start: '2026-10-07T18:00:00Z', stop: '2026-10-07T19:50:00Z', title: 'Já passou', episode: { series: { type: 'film' } } },
    { start: '2026-10-07T19:50:00Z', stop: '2026-10-07T21:45:00Z', title: 'E Se... Você Tivesse Uma Segunda Chance?', episode: { series: { type: 'film', name: 'E Se... Você Tivesse Uma Segunda Chance?' }, poster: { path: 'https://images.pluto.tv/e/p.jpg?fill=blur' } } },
    { start: '2026-10-08T01:00:00Z', stop: '2026-10-08T03:00:00Z', title: 'E se... você tivesse uma segunda chance? (2018)', episode: { series: { type: 'film' } } },
  ] },
  { _id: 'c2', number: 900, name: 'Notícias', slug: 'noticias', timelines: [
    { start: '2026-10-07T20:00:00Z', stop: '2026-10-07T21:00:00Z', title: 'Jornal', episode: { series: { type: 'live' } } },
  ] },
  { _id: 'c3', number: 501, name: 'Séries', slug: 'series', timelines: [
    { start: '2026-10-07T20:00:00Z', stop: '2026-10-07T20:30:00Z', title: 'Piloto', episode: { name: 'Piloto', season: 1, number: 1, series: { type: 'tv', name: 'Lost' } } },
  ] },
]
const grade = lerGradePluto({ versao: 2, atualizadoEm: AGORA, dados: JSON.stringify(montarGrade(api, AGORA)) })

test('grade: tira o que já acabou e programas ao vivo de notícia', () => {
  assert.equal(grade.programas.length, 3)
  assert.ok(!grade.programas.some((p) => p.titulo === 'Já passou' || p.titulo === 'Jornal'))
  assert.equal(grade.programas[0].canal.logo, 'https://images.pluto.tv/c1/logo.png')
})

test('filme: casa pelo título (acentos, pontuação e ano não atrapalham)', () => {
  const midia = { tipo: 'filme', titulo: 'E Se... Você Tivesse uma Segunda Chance?', tituloOriginal: 'Second Act' }
  const lista = programasDoTitulo(grade, midia, AGORA)
  assert.equal(lista.length, 2)
  assert.ok(noAr(lista[0], AGORA))
  assert.ok(!noAr(lista[1], AGORA))
  assert.equal(linkCanalPluto(lista[0].canal), 'https://pluto.tv/br/live-tv/filmes')
})

test('série: casa pelo nome da série', () => {
  const [p] = programasDoTitulo(grade, { tipo: 'serie', titulo: 'Lost' }, AGORA)
  assert.deepEqual([p.serie, p.titulo, p.filme], ['Lost', 'Lost', false])
  assert.equal(programasDoTitulo(grade, { tipo: 'filme', titulo: 'Outro filme' }, AGORA).length, 0)
})

test('normalização e link sem slug', () => {
  assert.equal(normalizarTituloPluto('Velozes & Furiosos (2001)'), 'velozes e furiosos')
  assert.equal(linkCanalPluto({ id: 'abc123' }), 'https://pluto.tv/br/live-tv/abc123')
})

test('canal dedicado: episódios seguidos da mesma série viram um bloco', () => {
  const ep = (h1, h2, n) => ({ start: `2026-10-07T${h1}:00:00Z`, stop: `2026-10-07T${h2}:00:00Z`, title: `Ep ${n}`, episode: { name: `Ep ${n}`, number: n, series: { type: 'tv', name: 'Mr. Bean' } } })
  const g = montarGrade([{ _id: 'bean', number: 1, name: 'Mr. Bean', slug: 'mr-bean', timelines: [ep('20', '21', 1), ep('21', '22', 2), ep('22', '23', 3)] }], AGORA)
  assert.deepEqual(g.programas, [['bean', Date.parse('2026-10-07T20:00:00Z'), Date.parse('2026-10-07T23:00:00Z'), 'Mr. Bean', 'Mr. Bean', 's', null]])
})

test('slug do canal a partir do link colado', () => {
  assert.equal(slugDoCanalPluto('https://pluto.tv/br/live-tv/mr-bean-ptbr'), 'mr-bean-ptbr')
  assert.equal(slugDoCanalPluto('https://pluto.tv/br/live-tv/mr-bean-ptbr/details?x=1'), 'mr-bean-ptbr')
  assert.equal(slugDoCanalPluto('mr-bean-ptbr'), 'mr-bean-ptbr')
  assert.equal(slugDoCanalPluto('https://pluto.tv/br/'), null)
  assert.equal(slugDoCanalPluto(''), null)
})

test('filmes no ar: só filmes, um por título, com pôster', () => {
  const lista = filmesNoAr(grade, AGORA)
  assert.deepEqual(lista.map((p) => p.titulo), ['E Se... Você Tivesse Uma Segunda Chance?'])
  assert.equal(lista[0].poster, 'https://images.pluto.tv/e/p.jpg')
})

const servidor = require('../functions/pluto.js')

test('TMDB: escolhe pelo nome igual, aceita começo do nome e confere o ano', () => {
  const r = [
    { id: 1, title: 'Sexta-Feira 13', original_title: 'Friday the 13th', release_date: '1980-05-09' },
    { id: 2, title: 'Sexta-Feira 13: Parte 5 - Um Novo Começo', original_title: 'Friday the 13th: A New Beginning', release_date: '1985-03-22' },
  ]
  assert.equal(servidor.escolherTmdb(r, 'Sexta-Feira 13 - Parte 5', true)?.id, 2)
  assert.equal(servidor.escolherTmdb(r, 'Sexta-Feira 13 (1980)', true, 1980)?.id, 1)
  assert.equal(servidor.escolherTmdb(r, 'Outro Filme', true), null)
  assert.equal(servidor.escolherTmdb([{ id: 9, name: 'Lost', original_name: 'Lost', first_air_date: '2004-09-22' }], 'Lost', false)?.id, 9)
})

test('mapa: procura só o que é novo, liga a grade e esquece o que sumiu', async () => {
  const AG = Date.parse('2026-10-08T15:00:00Z')
  const programas = [
    ['c1', AG, AG + 1, 'Matrix', null, 'f', 'https://pluto/p.jpg'],
    ['c2', AG, AG + 1, 'Lost', 'Lost', 's', null],
    ['c3', AG, AG + 1, 'Já conhecido', null, 'f', null],
  ]
  const mapa = {
    'f:ja conhecido': ['filme:5', '/ja.jpg', 1999, AG - 1000, AG - 1000],
    'f:antigo': ['filme:6', null, null, AG - 100 * 24 * 3600e3, AG - 100 * 24 * 3600e3],
  }
  const pedidos = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    pedidos.push(`${u.pathname.split('/').pop()}:${u.searchParams.get('query')}`)
    const filme = u.pathname.endsWith('movie')
    const results = filme
      ? [{ id: 603, title: 'Matrix', original_title: 'The Matrix', release_date: '1999-03-31', poster_path: '/matrix.jpg' }]
      : [{ id: 4607, name: 'Lost', original_name: 'Lost', first_air_date: '2004-09-22', poster_path: '/lost.jpg' }]
    return { ok: true, json: async () => ({ results }) }
  }
  try {
    const mudou = await servidor.completarMapa(mapa, programas, 'chave', AG)
    assert.equal(mudou, true)
  } finally {
    globalThis.fetch = original
  }
  assert.deepEqual(pedidos.sort(), ['movie:Matrix', 'tv:Lost'])
  assert.equal(mapa['f:antigo'], undefined)
  servidor.aplicarMapa(programas, mapa)
  assert.deepEqual(programas.map((p) => [p[7], p[6]]), [['filme:603', '/matrix.jpg'], ['serie:4607', '/lost.jpg'], ['filme:5', '/ja.jpg']])

  // no app: a grade v3 casa pelo código, mesmo com o nome diferente
  const grade = lerGradePluto({ versao: 3, dados: JSON.stringify({ canais: { c1: [1, 'Filmes', 'filmes', null] }, programas }) })
  const [p] = programasDoTitulo(grade, { tipo: 'filme', chave: 'filme:603', titulo: 'Matrix (nome diferente no app)' }, AG)
  assert.equal(p.chave, 'filme:603')
  assert.equal(programasDoTitulo(grade, { tipo: 'filme', chave: 'filme:999', titulo: 'Matrix' }, AG).length, 0)
})

test('exibição: no ar agora ou a próxima; sem nada, null', () => {
  const midia = { tipo: 'filme', titulo: 'E Se... Você Tivesse uma Segunda Chance?' }
  assert.ok(noAr(exibicaoDoTitulo(grade, midia, AGORA), AGORA))
  // depois que acabou a exibição das 19h50, a próxima é a da madrugada
  const depois = Date.parse('2026-10-07T22:00:00Z')
  const proxima = exibicaoDoTitulo(grade, midia, depois)
  assert.equal(proxima.inicio, Date.parse('2026-10-08T01:00:00Z'))
  assert.ok(!noAr(proxima, depois))
  assert.equal(exibicaoDoTitulo(grade, { tipo: 'filme', titulo: 'Outro filme' }, AGORA), null)
})

test('quando passa: hoje, amanhã, com e sem minutos (hora local)', () => {
  const agora = new Date(2026, 9, 8, 13, 0).getTime()
  assert.equal(quandoPassaPluto(new Date(2026, 9, 8, 22, 0).getTime(), agora), 'Hoje às 22h')
  assert.equal(quandoPassaPluto(new Date(2026, 9, 8, 14, 5).getTime(), agora), 'Hoje às 14h05')
  assert.equal(quandoPassaPluto(new Date(2026, 9, 9, 1, 30).getTime(), agora), 'Amanhã às 1h30')
  assert.equal(quandoPassaPluto(new Date(2026, 9, 10, 9, 0).getTime(), agora), 'Sáb às 9h')
})

test('faixa da Início e "Meus streamings"', () => {
  assert.equal(mostrarFaixaPluto(undefined), true)
  assert.equal(mostrarFaixaPluto({ streamingAtivo: false, streamingSelecionados: [8] }), true) // filtro desligado
  assert.equal(mostrarFaixaPluto({ streamingAtivo: true, streamingSelecionados: [] }), true)   // nada marcado
  assert.equal(mostrarFaixaPluto({ streamingAtivo: true, streamingSelecionados: [8, 300] }), true)
  assert.equal(mostrarFaixaPluto({ streamingAtivo: true, streamingSelecionados: [8, 119] }), false)
})

test('canais fixos em lista: mais recentes primeiro, sem entradas quebradas', () => {
  const lista = listaCanaisFixos({
    'serie:1234': { slug: 'mr-bean', nome: 'Mr. Bean', titulo: 'Mr. Bean', em: 10 },
    'filme:603': { slug: 'matrix', em: 20 },
    'filme:1': null,
  })
  assert.deepEqual(lista.map((c) => c.chave), ['filme:603', 'serie:1234'])
  assert.deepEqual([lista[0].tipo, lista[0].id, lista[0].titulo, lista[0].nome], ['filme', 603, null, null])
})
