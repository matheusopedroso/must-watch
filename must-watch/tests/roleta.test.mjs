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
  // todos já saíram: recomeça, menos o último que saiu (não cai no mesmo duas vezes seguidas)
  assert.deepEqual(candidatosDaRoleta(ITENS, { jaVisto: visto, jaSorteados: ['a', 'c', 'd'] }).map((i) => i.chave), ['a', 'c'])
  assert.deepEqual(candidatosDaRoleta([ITENS[0]], { jaSorteados: ['a'] }).map((i) => i.chave), ['a']) // um só: ele mesmo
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

test('quanto tempo você tem: só os que cabem (sem a duração, fica de fora com limite)', async () => {
  const { cabeNoTempo, TEMPOS_DA_ROLETA } = await import('@/utils/roleta')
  const itens = [
    { chave: 'curto', duracao: 85 }, { chave: 'longo', duracao: 169 }, { chave: 'episodio', duracao: 45 }, { chave: 'sem' },
  ]
  assert.deepEqual(candidatosDaRoleta(itens, { maxMinutos: 90 }).map((i) => i.chave), ['curto', 'episodio'])
  assert.deepEqual(candidatosDaRoleta(itens, { maxMinutos: null }).map((i) => i.chave), ['curto', 'longo', 'episodio', 'sem'])
  assert.deepEqual(candidatosDaRoleta(itens, { maxMinutos: 30 }), [])
  assert.equal(cabeNoTempo({ duracao: 120 }, 120), true)
  assert.equal(TEMPOS_DA_ROLETA[0].minutos, null) // o primeiro é o "Tanto faz"
})
