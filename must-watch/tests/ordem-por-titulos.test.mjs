/* A ordem das grades de Dubladores e Estúdios (utils/ordemPorTitulos.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { opcoesDeOrdemPorTitulos, ordenarPorTitulos } from '@/utils/ordemPorTitulos'

test('ordenarPorTitulos: mais títulos primeiro (empate pelo nome); A → Z; sem mexer na lista', () => {
  const lista = [{ nome: 'Bruno', obras: 3 }, { nome: 'Ana', obras: 10 }, { nome: 'Álvaro', obras: 3 }, { nome: 'Caio' }]
  assert.deepEqual(ordenarPorTitulos(lista).map((d) => d.nome), ['Ana', 'Álvaro', 'Bruno', 'Caio'])
  assert.deepEqual(ordenarPorTitulos(lista, 'nome').map((d) => d.nome), ['Álvaro', 'Ana', 'Bruno', 'Caio'])
  assert.equal(lista[0].nome, 'Bruno')
  assert.deepEqual(ordenarPorTitulos(undefined), [])
})

test('opcoesDeOrdemPorTitulos: marca a escolhida, com ícone', () => {
  const ops = opcoesDeOrdemPorTitulos('nome')
  assert.deepEqual(ops.map((o) => [o.id, o.ativa]), [['titulos', false], ['nome', true]])
  assert.ok(ops.every((o) => o.icone && o.rotulo))
})
