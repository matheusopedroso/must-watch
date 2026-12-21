/* Desfazer importação: o retrato de antes e o que gravar para voltar (utils/desfazerImportacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { retratoAntes, planoDeDesfazer, mudouAlgo } from '@/utils/desfazerImportacao'

const ator = (id, nome) => ({ id, nome, personagem: 'P' })
const antes = {
  1: [{ id: 10, nome: 'Wendel Bezerra' }],
  2: [],
}

test('o retrato guarda, de cada ator que a importação mexe, a lista de antes (vazia também)', () => {
  const r = retratoAntes('filme:1', [{ ator: ator(1, 'A'), lista: [{ id: 11, nome: 'Novo' }] }, { ator: ator(2, 'B'), lista: [{ id: 12, nome: 'X' }] }], {
    dubladoresDe: (chave, id) => antes[id] || [], vozes: [{ nome: 'V1' }], ficha: { versoes: [{ id: 'v1', estudio: 'Delart' }] }, revisao: { status: 'automatica' },
  })
  assert.deepEqual(r.atores.map((a) => [a.ator.id, a.lista.map((d) => d.nome)]), [[1, ['Wendel Bezerra']], [2, []]])
  assert.deepEqual(r.vozes, [{ nome: 'V1' }])
  assert.equal(r.revisao, 'automatica')
})

test('o plano volta cada ator à lista de antes e a revisão ao que era', () => {
  const r = retratoAntes('filme:1', [{ ator: ator(2, 'B'), lista: [{ id: 12, nome: 'X' }] }], { dubladoresDe: () => [], vozes: [], ficha: null, revisao: null })
  const p = planoDeDesfazer(r)
  assert.deepEqual(p.entradas, [{ ator: ator(2, 'B'), lista: [] }])
  assert.deepEqual(p.extras, {}) // não tinha revisão (cadastrada à mão): não marca nada
  assert.deepEqual(planoDeDesfazer({ ...r, revisao: 'automatica' }).extras, { revisao: 'automatica' })
})

test('vozes e ficha só voltam se mudaram', () => {
  assert.equal(mudouAlgo([{ nome: 'A' }], [{ nome: 'A' }]), false)
  assert.equal(mudouAlgo([{ nome: 'A' }], [{ nome: 'A' }, { nome: 'B' }]), true)
  assert.equal(mudouAlgo(null, { versoes: [] }), true)
})

test('as cópias são independentes do estado vivo (mudar depois não muda o retrato)', () => {
  const vivas = [{ nome: 'V1' }]
  const r = retratoAntes('filme:1', [], { dubladoresDe: () => [], vozes: vivas, ficha: null, revisao: null })
  vivas.push({ nome: 'V2' })
  assert.equal(r.vozes.length, 1)
})
