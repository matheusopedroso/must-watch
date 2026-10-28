import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { ehVozOficial, lerVozOficial, textoVozOficial, vozesOficiais } from '@/utils/vozOficial'
import { fichaDaPessoa } from '@/utils/detalhesPessoa'
import { marcasDoEixo, resumoDaLinha, titulosPorAno } from '@/utils/linhaDoTempo'

const require = createRequire(import.meta.url)

// dubladores/{id}.obras: { chave do índice: { chave da obra, atorId, atorNome } }
const doc = (id, obras, extra = {}) => ({ id, data: () => ({ obras: Object.fromEntries(obras.map(([obra, ator, nome], i) => [`${obra}|${ator}|${i}`, { chave: obra, atorId: ator, atorNome: nome }])), ...extra }) })
const docs = [
  // Mauro: John Goodman em 4 de 5 títulos; Dave Bautista em 2 (pouco)
  doc('mauro', [['filme:1', 10, 'John Goodman'], ['filme:2', 10, 'John Goodman'], ['filme:3', 10, 'John Goodman'], ['filme:4', 10, 'John Goodman'], ['filme:4', 10, 'John Goodman'], ['filme:7', 20, 'Dave Bautista'], ['filme:8', 20, 'Dave Bautista']]),
  doc('outro', [['filme:5', 10, 'John Goodman'], ['filme:9', 30, 'Ator X'], ['filme:10', 30, 'Ator X'], ['filme:11', 30, 'Ator X']]),
  // empate no topo em Ator Y: ninguém é a voz oficial
  doc('a', [['filme:20', 40, 'Ator Y'], ['filme:21', 40, 'Ator Y'], ['filme:22', 40, 'Ator Y']]),
  doc('b', [['filme:23', 40, 'Ator Y'], ['filme:24', 40, 'Ator Y'], ['filme:25', 40, 'Ator Y']]),
]

test('voz oficial: 3+ títulos e 60%+ dos títulos dublados do ator; empate não vale', () => {
  assert.equal(ehVozOficial(3, 5), true)
  assert.equal(ehVozOficial(2, 2), false)
  assert.equal(ehVozOficial(5, 10), false)
  const r = vozesOficiais(docs)
  assert.deepEqual(r.get('mauro'), [{ id: '10', nome: 'John Goodman', n: 4, total: 5 }])
  assert.deepEqual(r.get('outro'), [{ id: '30', nome: 'Ator X', n: 3, total: 3 }])
  assert.equal(r.has('a'), false)
  assert.equal(r.has('b'), false)
})

test('voz oficial: o campo lido e a linha da ficha', () => {
  assert.deepEqual(lerVozOficial([{ id: 10, nome: 'A', n: 4, total: 5 }, { id: 1, nome: '', n: 1, total: 1 }, null]), [{ id: '10', nome: 'A', n: 4, total: 5 }])
  assert.deepEqual(lerVozOficial(undefined), [])
  const lista = ['A', 'B', 'C', 'D', 'E'].map((nome, i) => ({ id: String(i), nome, n: 3, total: 3 }))
  assert.equal(textoVozOficial(lista), 'A · B · C +2')
  const ficha = fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens: [], vozOficial: lista.slice(0, 1) })
  assert.deepEqual(ficha, [{ rotulo: 'Voz oficial de', valor: 'A' }])
})

test('voz oficial no servidor: grava só onde mudou e apaga de quem deixou de ter', async () => {
  const { mudancasDaVozOficial } = require('../functions/vozOficial.js')
  const igual = doc('mauro', [['filme:1', 10, 'John Goodman'], ['filme:2', 10, 'John Goodman'], ['filme:3', 10, 'John Goodman']], {
    vozOficial: [{ id: '10', nome: 'John Goodman', n: 3, total: 3 }],
  })
  const deixou = doc('velho', [['filme:9', 50, 'Z']], { vozOficial: [{ id: '50', nome: 'Z', n: 3, total: 3 }] })
  const novo = doc('novo', [['filme:30', 60, 'W'], ['filme:31', 60, 'W'], ['filme:32', 60, 'W']])
  const { mudancas } = mudancasDaVozOficial([igual, deixou, novo])
  assert.deepEqual(mudancas, [{ id: 'velho', valor: null }, { id: 'novo', valor: [{ id: '60', nome: 'W', n: 3, total: 3 }] }])
})

test('linha do tempo: títulos por ano sem repetir, anos vazios no meio, pico e década', () => {
  const dublagens = [
    { chave: 'filme:1', ano: '1995' }, { chave: 'filme:1', ano: '1995' }, { chave: 'filme:2', ano: '1997-05-01' },
    { chave: 'filme:3', ano: 1997 }, { chave: 'filme:4', ano: '2003' }, { chave: 'filme:5', ano: '' },
  ]
  const anos = titulosPorAno(dublagens)
  assert.equal(anos.length, 9) // 1995 a 2003
  assert.deepEqual(anos.slice(0, 3), [{ ano: 1995, total: 1 }, { ano: 1996, total: 0 }, { ano: 1997, total: 2 }])
  const r = resumoDaLinha(anos)
  assert.deepEqual([r.inicio, r.fim, r.total, r.pico.ano], [1995, 2003, 4, 1997])
  assert.deepEqual(r.decada, { decada: 1990, total: 3, texto: 'Anos 1990' })
  assert.equal(resumoDaLinha([]), null)
  assert.deepEqual(marcasDoEixo(titulosPorAno([{ chave: 'a', ano: 1988 }, { chave: 'b', ano: 2021 }])), [1988, 2000, 2010, 2021]) // 1990 encostaria no 1988
  assert.deepEqual(marcasDoEixo(anos), [1995, 2003]) // a década colada na ponta sai
})

test('ficha: "Na dublagem" abre a linha do tempo só com 5+ títulos', () => {
  const dublagens = (n) => Array.from({ length: n }, (_, i) => ({ chave: `filme:${i}`, atorId: 1, personagem: 'X' }))
  assert.equal(fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens: dublagens(5) })[0].acao, 'linha-do-tempo')
  assert.equal(fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens: dublagens(4) })[0].acao, undefined)
})
