import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deslocamentos, destinoDoArrasto, moverPara, rolagemNaBorda, vaoEntre } from '../src/utils/reordenar.js'

/* três itens de 100px com 16px de vão: topos 0, 116, 232 (meios 50, 166, 282) */
const CAIXAS = [{ topo: 0, altura: 100 }, { topo: 116, altura: 100 }, { topo: 232, altura: 100 }]

test('moverPara: tira de um lugar e põe no outro; fora da lista, a mesma', () => {
  assert.deepEqual(moverPara(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd'])
  assert.deepEqual(moverPara(['a', 'b', 'c', 'd'], 3, 1), ['a', 'd', 'b', 'c'])
  const lista = ['a', 'b']
  assert.equal(moverPara(lista, 1, 1), lista)
  assert.equal(moverPara(lista, 0, 5), lista)
  assert.equal(moverPara(lista, -1, 0), lista)
})

test('destinoDoArrasto: passa do vizinho quando a borda cruza o meio dele', () => {
  assert.equal(destinoDoArrasto(CAIXAS, 0, 0), 0)
  assert.equal(destinoDoArrasto(CAIXAS, 0, 66), 0) // a borda de baixo em 166: ainda não passou
  assert.equal(destinoDoArrasto(CAIXAS, 0, 67), 1)
  assert.equal(destinoDoArrasto(CAIXAS, 0, 400), 2) // além do fim: o último lugar
  assert.equal(destinoDoArrasto(CAIXAS, 2, -183), 0) // a borda de cima em 49: passou do meio do primeiro
  assert.equal(destinoDoArrasto(CAIXAS, 2, -60), 2)
  assert.equal(destinoDoArrasto(CAIXAS, 1, -67), 0)
})

test('destinoDoArrasto: um item alto passa por um baixo sem precisar andar a altura toda', () => {
  const caixas = [{ topo: 0, altura: 600 }, { topo: 616, altura: 100 }]
  assert.equal(destinoDoArrasto(caixas, 0, 67), 1)
})

test('deslocamentos: os do caminho andam o tamanho do arrastado mais o vão', () => {
  assert.equal(vaoEntre(CAIXAS), 16)
  assert.deepEqual(deslocamentos(CAIXAS, 0, 2), [0, -116, -116])
  assert.deepEqual(deslocamentos(CAIXAS, 2, 1), [0, 116, 0])
  assert.deepEqual(deslocamentos(CAIXAS, 1, 1), [0, 0, 0])
  assert.equal(vaoEntre([{ topo: 0, altura: 10 }]), 0)
})

test('rolagemNaBorda: rola perto das bordas, mais rápido quanto mais perto', () => {
  assert.equal(rolagemNaBorda(400, 800), 0)
  assert.equal(rolagemNaBorda(0, 800), -16)
  assert.ok(rolagemNaBorda(80, 800) < 0 && rolagemNaBorda(80, 800) > -16)
  assert.equal(rolagemNaBorda(800, 800), 16)
  assert.equal(rolagemNaBorda(-20, 800), -16) // fora da tela, no máximo
})
