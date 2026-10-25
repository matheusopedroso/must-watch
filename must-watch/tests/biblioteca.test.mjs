import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itensDaBiblioteca } from '../src/utils/biblioteca.js'

test('biblioteca: junta histórico, pausadas e Quero ver do tipo, sem repetir (o histórico vence)', () => {
  const historico = [{ chave: 'serie:1', tipo: 'serie', notaUsuario: 4 }, { chave: 'filme:2', tipo: 'filme' }]
  const pausadas = [{ chave: 'serie:1', tipo: 'serie' }, { chave: 'serie:3', tipo: 'serie' }]
  const queroVer = [{ chave: 'serie:4', tipo: 'serie' }, { chave: 'serie:3', tipo: 'serie' }, { chave: 'filme:5', tipo: 'filme' }]
  const series = itensDaBiblioteca({ historico, pausadas, queroVer }, 'serie')
  assert.deepEqual(series.map((i) => i.chave), ['serie:1', 'serie:3', 'serie:4'])
  assert.equal(series[0].notaUsuario, 4)
  assert.deepEqual(itensDaBiblioteca({ historico, pausadas, queroVer }, 'filme').map((i) => i.chave), ['filme:2', 'filme:5'])
  assert.deepEqual(itensDaBiblioteca({}, 'filme'), [])
})
