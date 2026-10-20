/* Roleta da lista (utils/roleta.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TAMANHO_DA_FITA, candidatosDaRoleta, fitaDaRoleta, sortear } from '@/utils/roleta'

const ITENS = ['a', 'b', 'c', 'd'].map((chave) => ({ chave, titulo: chave.toUpperCase() }))

test('candidatos: sem os vistos (se pedido) e sem repetir na rodada', () => {
  const visto = (k) => k === 'b'
  assert.deepEqual(candidatosDaRoleta(ITENS, { jaVisto: visto }).map((i) => i.chave), ['a', 'c', 'd'])
  assert.deepEqual(candidatosDaRoleta(ITENS, { jaVisto: visto, soNaoVistos: false }).map((i) => i.chave), ['a', 'b', 'c', 'd'])
  assert.deepEqual(candidatosDaRoleta(ITENS, { jaVisto: visto, jaSorteados: ['a', 'c'] }).map((i) => i.chave), ['d'])
  // todos já saíram: volta a lista inteira
  assert.deepEqual(candidatosDaRoleta(ITENS, { jaVisto: visto, jaSorteados: ['a', 'c', 'd'] }).map((i) => i.chave), ['a', 'c', 'd'])
  assert.deepEqual(candidatosDaRoleta([], {}), [])
})

test('sortear: dentro do intervalo', () => {
  assert.equal(sortear(4, () => 0), 0)
  assert.equal(sortear(4, () => 0.999999), 3)
  assert.equal(sortear(4, () => 1), 3)
  assert.equal(sortear(0), -1)
})

test('fita: termina no sorteado, sem vizinhos iguais', () => {
  let s = 0.1
  const aleatorio = () => { s = (s * 9301 + 0.49297) % 1; return s }
  for (let rodada = 0; rodada < 50; rodada++) {
    const escolhido = ITENS[rodada % 4]
    const fita = fitaDaRoleta(ITENS, escolhido, { aleatorio })
    assert.equal(fita.length, TAMANHO_DA_FITA)
    assert.equal(fita.at(-1), escolhido)
    fita.slice(1).forEach((item, i) => assert.notEqual(item.chave, fita[i].chave))
  }
  assert.deepEqual(fitaDaRoleta(ITENS.slice(0, 1), ITENS[0]).every((i) => i === ITENS[0]), true)
  assert.deepEqual(fitaDaRoleta(ITENS, null), [])
})

test('fita com 2 candidatos: alterna e para no sorteado', () => {
  const dois = ITENS.slice(0, 2)
  for (let i = 0; i < 20; i++) {
    const fita = fitaDaRoleta(dois, dois[i % 2])
    assert.equal(fita.at(-1), dois[i % 2])
    fita.slice(1).forEach((item, k) => assert.notEqual(item.chave, fita[k].chave))
  }
})
