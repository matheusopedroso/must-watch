import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FILAS_ADMIN, MENU_ADMIN, itemAtivo, tituloDaTela, totalPendente } from '../src/utils/adminMenu.js'
import { temIcone } from '../src/utils/icones.js'

test('menu: ids únicos e todo item com ícone que existe', () => {
  const itens = MENU_ADMIN.flatMap((g) => g.itens)
  assert.equal(new Set(itens.map((i) => i.id)).size, itens.length)
  for (const i of itens) assert.ok(temIcone(i.icone), `${i.id}: ${i.icone}`)
})

test('itemAtivo e tituloDaTela: a lista de espera é a aba da Divulgação', () => {
  assert.equal(itemAtivo('divulgacao', 'lista'), 'lista-espera')
  assert.equal(itemAtivo('divulgacao', 'cartoes'), 'divulgacao')
  assert.equal(itemAtivo('testadores'), 'testadores')
  assert.equal(tituloDaTela('base-dados'), 'Base de dados')
  assert.equal(itemAtivo('nao-existe'), '')
  assert.equal(tituloDaTela('admin'), 'Visão geral')
  assert.equal(tituloDaTela('divulgacao', 'lista'), 'Lista de espera')
  assert.equal(tituloDaTela('nao-existe'), 'Administração')
})

test('filas e total pendente', () => {
  assert.deepEqual(FILAS_ADMIN.map((f) => f.pendente), ['relatos', 'sugestoes', 'remocoes', 'lista-espera', 'editores'])
  assert.equal(totalPendente({}), null)
  assert.equal(totalPendente({ relatos: 2, sugestoes: null, remocoes: 0, 'lista-espera': 5, editores: 1 }), 8)
  assert.equal(totalPendente({ relatos: 0, sugestoes: 0, remocoes: 0, 'lista-espera': 0, editores: 0 }), 0)
})
