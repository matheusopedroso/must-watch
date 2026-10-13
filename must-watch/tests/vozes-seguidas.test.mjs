/* Vozes que você segue: ordem, teto do plano, "desde quando" e os rostos do atalho (utils/vozesSeguidas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { desdeQuando, ordenarSeguidas, resumoDoTeto, rostosDoAtalho } from '@/utils/vozesSeguidas'

const lista = [
  { id: '1', nome: 'Wendel Bezerra', em: 300 },
  { id: '2', nome: 'Ana Lúcia Menezes', em: 100 },
  { id: '3', nome: 'Élcio Romar' },
  { id: '4', nome: 'Guilherme Briggs', em: 300 },
]

test('ordenarSeguidas: A–Z com acento no lugar certo; recentes primeiro, sem data no fim; sem mexer na lista', () => {
  assert.deepEqual(ordenarSeguidas(lista).map((d) => d.id), ['2', '3', '4', '1'])
  assert.deepEqual(ordenarSeguidas(lista, 'recentes').map((d) => d.id), ['4', '1', '2', '3']) // empate: por nome
  assert.deepEqual(lista.map((d) => d.id), ['1', '2', '3', '4'])
  assert.deepEqual(ordenarSeguidas(), [])
})

test('resumoDoTeto: com e sem limite no plano', () => {
  assert.match(resumoDoTeto(3, 5, 'gratis'), /^3 de 5 dubladores no plano /)
  assert.match(resumoDoTeto(1, null, 'cinefilo'), /^1 · sem limite no plano /)
})

test('desdeQuando e rostosDoAtalho', () => {
  assert.match(desdeQuando(new Date(2026, 9, 12).getTime()), /^Desde 12 de out/)
  assert.equal(desdeQuando(null), '')
  assert.equal(desdeQuando('abc'), '')
  assert.deepEqual(rostosDoAtalho(lista, 2).map((d) => d.id), ['4', '1'])
})
