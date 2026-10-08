import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { montarDestaquesDublagem } = require('../functions/destaques.js')

const obras = (n, comPoster = true) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`filme:${i}|a`, {
  chave: `filme:${i}`, titulo: `Filme ${i}`, poster: comPoster ? `/p${i}.jpg` : null, ano: 2000 + i, personagem: `P${i}`, dubladorFoto: '/f.jpg',
}]))
const doc = (id, dados) => ({ id, data: () => dados })
const SEMANA = 7 * 86_400_000

test('destaques: só quem tem foto e 12+ títulos com pôster; 7 por semana, 12 títulos cada', () => {
  const docs = [
    ...Array.from({ length: 10 }, (_, i) => doc(`d${i}`, { nome: `Dublador ${i}`, obras: obras(20 + i) })),
    doc('poucos', { nome: 'Poucos', obras: obras(5) }),
    doc('sem-poster', { nome: 'Sem pôster', obras: obras(30, false) }),
    doc('desativado', { nome: 'Fora', desativado: true, obras: obras(40) }),
  ]
  const r = montarDestaquesDublagem(docs, 100 * SEMANA)
  const lista = JSON.parse(r.dados)
  assert.equal(lista.length, 7)
  assert.ok(lista.every(([id]) => id.startsWith('d')))
  assert.ok(lista.every(([, , foto, total, titulos]) => foto === '/f.jpg' && total >= 20 && titulos.length === 12))
  assert.deepEqual(lista[0][4][0].length, 5) // [chave, titulo, poster, ano, personagem]
})

test('destaques: mesma semana, mesma escolha; semana seguinte, outra ordem', () => {
  const docs = Array.from({ length: 20 }, (_, i) => doc(`d${i}`, { nome: `D${i}`, obras: obras(15) }))
  const a = JSON.parse(montarDestaquesDublagem(docs, 100 * SEMANA).dados).map((x) => x[0])
  const b = JSON.parse(montarDestaquesDublagem(docs, 100 * SEMANA + 3 * 86_400_000).dados).map((x) => x[0])
  const c = JSON.parse(montarDestaquesDublagem(docs, 101 * SEMANA).dados).map((x) => x[0])
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
})
