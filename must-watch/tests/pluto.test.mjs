import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lerGradePluto, programasDoTitulo, normalizarTituloPluto, linkCanalPluto, noAr, slugDoCanalPluto, filmesNoAr } from '@/utils/pluto'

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
