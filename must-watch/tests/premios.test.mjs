/* Tradução do resumo de prêmios que vem do OMDb */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { premiosPtBr } from '@/utils/premios'

test('premiosPtBr: padrões do OMDb', () => {
  const casos = [
    ['Won 2 Oscars. 50 wins & 120 nominations total', 'Ganhou 2 Oscars. 50 vitórias e 120 indicações no total'],
    ['Won 1 Oscar. 3 wins & 1 nomination total', 'Ganhou 1 Oscar. 3 vitórias e 1 indicação no total'],
    ['Nominated for 3 Oscars. 10 wins & 25 nominations total', 'Indicado a 3 Oscars. 10 vitórias e 25 indicações no total'],
    ['Won 5 Primetime Emmys. 40 wins & 100 nominations total', 'Ganhou 5 Emmys. 40 vitórias e 100 indicações no total'],
    ['Nominated for 1 BAFTA Award. 2 wins & 4 nominations total', 'Indicado a 1 BAFTA. 2 vitórias e 4 indicações no total'],
    ['Won 1 Golden Globe. 9 wins total', 'Ganhou 1 Globo de Ouro. 9 vitórias no total'],
    ['1 nomination', '1 indicação'],
    ['N/A', null],
    ['', null],
  ]
  for (const [entrada, esperado] of casos) assert.equal(premiosPtBr(entrada), esperado, JSON.stringify(entrada))
})
