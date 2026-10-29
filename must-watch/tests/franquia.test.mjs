import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nomeDaFranquia, resumoDaFranquia, textoDoPeriodo } from '@/utils/franquia'

test('nome da franquia: sem o "Coleção" do TMDB', () => {
  assert.equal(nomeDaFranquia('Harry Potter: Coleção'), 'Harry Potter')
  assert.equal(nomeDaFranquia('Hellraiser - Coleção'), 'Hellraiser')
  assert.equal(nomeDaFranquia('Coleção Jogos Mortais'), 'Jogos Mortais')
  assert.equal(nomeDaFranquia('Coleção de Star Wars'), 'Star Wars')
  assert.equal(nomeDaFranquia('The Matrix Collection'), 'The Matrix')
  assert.equal(nomeDaFranquia('Alien'), 'Alien')
})

const f = (n, data, nota, votos = 500, generoIds = []) => ({ chave: `filme:${n}`, titulo: `Filme ${n}`, data, nota, votos, generoIds })
const filmes = [
  f(1, '2001-11-16', 7.9, 500, [12, 14]),
  f(2, '2002-11-03', 7.7, 500, [12, 14]),
  f(3, '2004-05-31', 8.0, 500, [12, 14, 10751]),
  f(4, '2005-11-16', 7.8, 10, [12]), // poucos votos: fora da média
  f(5, '2030-01-01', null, 0, [14]), // ainda não estreou
]
const hoje = new Date('2026-10-29T12:00:00Z')

test('resumo: período e média só do que já estreou, o melhor avaliado e os gêneros mais comuns', () => {
  const r = resumoDaFranquia(filmes, { hoje })
  assert.equal(r.total, 5)
  assert.equal(r.lancados, 4)
  assert.equal(r.emBreve, 1)
  assert.deepEqual(r.periodo, { inicio: 2001, fim: 2005 })
  assert.equal(r.mediaTmdb, 7.9) // (7.9 + 7.7 + 8.0) / 3
  assert.equal(r.melhor.chave, 'filme:3')
  assert.deepEqual(r.generos, ['Aventura', 'Fantasia', 'Família'])
  assert.equal(textoDoPeriodo(r.periodo), '2001 – 2005')
  assert.equal(textoDoPeriodo({ inicio: 2001, fim: 2001 }), '2001')
})

test('resumo: seu progresso, o próximo a ver (na ordem), sua média e os dublados', () => {
  const r = resumoDaFranquia(filmes, {
    hoje,
    vistos: new Set(['filme:1', 'filme:3']),
    suasNotas: { 'filme:1': 5, 'filme:3': 4 },
    dublado: (x) => x.chave !== 'filme:4',
  })
  assert.equal(r.vistos, 2)
  assert.equal(r.pct, 50)
  assert.equal(r.proximo.chave, 'filme:2') // o primeiro que você pulou
  assert.equal(r.suaMedia, 4.5)
  assert.equal(r.avaliados, 2)
  assert.equal(r.dublados, 4)
  const tudo = resumoDaFranquia(filmes, { hoje, vistos: new Set(['filme:1', 'filme:2', 'filme:3', 'filme:4']) })
  assert.equal(tudo.proximo, null) // o que não estreou não conta como próximo
  assert.equal(tudo.pct, 100)
  assert.equal(resumoDaFranquia([]).periodo, null)
})
