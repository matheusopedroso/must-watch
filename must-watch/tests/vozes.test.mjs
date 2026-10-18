/* Vozes das obras: o índice (servidor e app montam igual) e o cruzamento com o histórico (utils/vozes.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  chaveCurta, chaveLonga, lerVozes, montarVozesDasObras, parteDaObra, partesNecessarias, topVozes, vozesCobrem, vozesDasChaves,
} from '@/utils/vozes'

const require = createRequire(import.meta.url)
const servidor = require('../functions/vozes.js')

const doc = (id, dados) => ({ id, data: () => dados })
const obras = (...chaves) => Object.fromEntries(chaves.map((c, i) => [`${c}|ator${i}`, { chave: c, titulo: c }]))
const docs = [
  doc('7339', { nome: 'Wendel', obras: obras('filme:1', 'filme:1', 'serie:9', 'pessoa:3') }), // repetida e chave estranha
  doc('mw-ana', { nome: 'Ana', obras: obras('filme:1', 'filme:2') }),
  doc('55', { nome: 'Desligado', desativado: true, obras: obras('filme:1') }),
  doc('66', { nome: '', obras: obras('filme:1') }),
  doc('77', { nome: 'Sem obras' }),
]

test('chave curta e longa', () => {
  assert.equal(chaveCurta('filme:603'), 'f603')
  assert.equal(chaveCurta('serie:1399'), 's1399')
  assert.equal(chaveCurta('pessoa:1'), null)
  assert.equal(chaveCurta('filme:abc'), null)
  assert.equal(chaveLonga('s1399'), 'serie:1399')
  assert.equal(chaveLonga('x1'), null)
})

test('o índice: cada dublador uma vez, sem desativado, sem nome ou sem obras; app e servidor iguais', () => {
  const r = servidor.montarVozesDasObras(docs, 10)
  assert.deepEqual(JSON.parse(r.principal.ids), ['7339', 'mw-ana'])
  assert.deepEqual(JSON.parse(r.principal.obras), { f1: [0, 1], s9: [0], f2: [1] })
  assert.equal(r.principal.partes, 1)
  assert.deepEqual(r.extras, [])
  assert.deepEqual(servidor.resumoDasVozes(r), { dubladores: 2, obras: 3, bytes: r.bytes, partes: 1 })
  assert.deepEqual(montarVozesDasObras(docs, 10), r)
})

test('dividido em partes: cada obra na parte do hash, igual no app e no servidor', () => {
  const muitos = Array.from({ length: 40 }, (_, i) => doc(String(i + 1), { nome: `D${i}`, obras: obras(...Array.from({ length: 30 }, (_, j) => `filme:${i * 30 + j}`)) }))
  const r = servidor.montarVozesDasObras(muitos, 1, 4000)
  assert.ok(r.principal.partes > 1)
  assert.equal(r.extras.length, r.principal.partes - 1)
  assert.deepEqual(montarVozesDasObras(muitos, 1, 4000), r)
  const lido = lerVozes(r.principal, r.extras)
  assert.equal(Object.keys(lido.obras).length, 1200)
  for (const [curta] of Object.entries(JSON.parse(r.extras[0].obras))) assert.equal(parteDaObra(curta, r.principal.partes), 1)
  assert.equal(servidor.parteDaObra('f10', 7), parteDaObra('f10', 7))
  assert.deepEqual(partesNecessarias(['f1', 'f1'], 1), [0])
})

test('lerVozes: versão errada ou estragado vira vazio', () => {
  assert.deepEqual(lerVozes(null), { ids: [], obras: {} })
  assert.deepEqual(lerVozes({ versao: 2, ids: '[]' }), { ids: [], obras: {} })
  assert.deepEqual(lerVozes({ versao: 1, ids: '{', obras: 'x' }), { ids: [], obras: {} })
})

test('cruzar com o histórico e escolher as vozes do período', () => {
  const indice = lerVozes(servidor.montarVozesDasObras(docs, 1).principal)
  const minhas = vozesDasChaves(indice, ['filme:1', 'serie:9', 'filme:2', 'filme:99'])
  assert.deepEqual(minhas, { 7339: ['filme:1', 'serie:9'], 'mw-ana': ['filme:1', 'filme:2'] })
  assert.equal(vozesCobrem({ chaves: ['filme:1', 'filme:2'] }, ['filme:1']), true)
  assert.equal(vozesCobrem({ chaves: ['filme:1'] }, ['filme:1', 'filme:3']), false)
  assert.equal(vozesCobrem(null, []), false)

  // empate de 2 a 2: desempata pelo total geral (da Busca)
  const top = topVozes(minhas, ['filme:1', 'serie:9', 'filme:2'], { totalGeral: (id) => (id === 'mw-ana' ? 50 : 10) })
  assert.deepEqual(top.map((v) => [v.id, v.total]), [['mw-ana', 2], ['7339', 2]])
  // no período só um título de cada: abaixo do mínimo, ninguém entra
  assert.deepEqual(topVozes(minhas, ['filme:2']), [])
  assert.deepEqual(topVozes(minhas, ['filme:2'], { minimo: 1 }).map((v) => v.id), ['mw-ana'])
})

test('obrasDubladas: as chaves curtas das obras com voz, iguais no servidor e no app; selo e filtro', async () => {
  const { lerObrasDubladas, temDublagem, chaveDaMidia } = await import('@/utils/vozes')
  const docs = [
    { id: '1', dados: { nome: 'A', obras: { x: { chave: 'serie:9' }, y: { chave: 'filme:2' } } } },
    { id: '2', dados: { nome: 'B', obras: { x: { chave: 'filme:2' }, y: { chave: 'pessoa:3' } } } },
    { id: '3', dados: { nome: 'C', desativado: true, obras: { x: { chave: 'filme:77' } } } },
  ]
  const r = montarVozesDasObras(docs, 5)
  assert.deepEqual(r.dubladas, { versao: 1, atualizadoEm: 5, total: 2, obras: 'f2 s9' })
  const conjunto = lerObrasDubladas(r.dubladas)
  assert.ok(temDublagem(conjunto, { chave: 'filme:2' }))
  assert.ok(temDublagem(conjunto, { tipo: 'serie', id: 9 }))
  assert.equal(temDublagem(conjunto, { chave: 'filme:77' }), false)
  assert.equal(temDublagem(null, { chave: 'filme:2' }), false)
  assert.equal(lerObrasDubladas(null).size, 0)
  assert.equal(lerObrasDubladas({ versao: 2, obras: 'f1' }).size, 0)
  assert.equal(chaveDaMidia({ tipo: 'filme', id: 3 }), 'filme:3')
  assert.equal(chaveDaMidia({}), '')
})
