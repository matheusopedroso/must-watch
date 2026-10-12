import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ICONES, elementosDoIcone } from '../src/utils/icones.js'

test('o desenho vira elementos com os atributos certos', () => {
  assert.deepEqual(elementosDoIcone('lupa'), [
    { tag: 'circle', attrs: { cx: '11', cy: '11', r: '7' } },
    { tag: 'path', attrs: { d: 'm20 20-3.5-3.5' } },
  ])
})

test('todo ícone do dicionário tem pelo menos um elemento, e só de desenho', () => {
  const permitidos = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon'])
  for (const nome of Object.keys(ICONES)) {
    const els = elementosDoIcone(nome)
    assert.ok(els.length > 0, nome)
    for (const e of els) assert.ok(permitidos.has(e.tag), `${nome}: ${e.tag}`)
  }
})

test('nome desconhecido não quebra: desenha nada', () => {
  assert.deepEqual(elementosDoIcone('nao-existe'), [])
})

test('a mesma leitura é reaproveitada', () => {
  assert.equal(elementosDoIcone('seta-direita'), elementosDoIcone('seta-direita'))
})
