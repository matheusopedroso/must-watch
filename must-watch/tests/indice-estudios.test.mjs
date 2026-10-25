import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarIndiceEstudios, lerIndiceEstudios, aplicarNoIndiceEstudios, entradaDoEstudio, contagensDoIndice } from '@/utils/indiceEstudios'

const docs = [
  { id: 'delart', dados: { nome: 'Delart', logo: 'https://x/l.png', localizacao: 'Rio de Janeiro', fundacao: '1974' } },
  { id: 'dublavideo', dados: { nome: 'Dublavídeo', situacao: 'encerrado' } },
  { id: 'dublavideo-2', dados: { nome: 'dublavideo', desativado: true } }, // duplicado desativado
  { id: 'velho', dados: { nome: 'Estúdio Velho', desativado: true } },
  { id: 'lixo', dados: { nome: '' } },
]

test('monta: um por slug, sem desativados, em ordem de nome', () => {
  const doc = montarIndiceEstudios(docs, 10)
  assert.equal(doc.versao, 1)
  assert.equal(doc.total, 2)
  const lista = lerIndiceEstudios(doc)
  assert.deepEqual(lista.map((e) => e.id), ['delart', 'dublavideo'])
  assert.deepEqual(lista[0], { id: 'delart', nome: 'Delart', desativado: false, logo: 'https://x/l.png', localizacao: 'Rio de Janeiro', fundacao: '1974', situacao: 'ativo', obras: 0, vozes: 0 })
  assert.equal(lista[1].situacao, 'encerrado')
})

test('lê: documento ausente, de outra versão ou estragado → lista vazia', () => {
  assert.deepEqual(lerIndiceEstudios(null), [])
  assert.deepEqual(lerIndiceEstudios({ versao: 9, dados: '[]' }), [])
  assert.deepEqual(lerIndiceEstudios({ versao: 1, dados: '{quebrado' }), [])
})

test('aplica: entra, muda só o que veio e sai', () => {
  let doc = montarIndiceEstudios(docs, 10)
  doc = aplicarNoIndiceEstudios(doc, [{ id: 'unidub', nome: 'Unidub' }], 20)
  assert.deepEqual(lerIndiceEstudios(doc).map((e) => e.id), ['delart', 'dublavideo', 'unidub'])
  doc = aplicarNoIndiceEstudios(doc, [{ id: 'delart', localizacao: 'Niterói' }], 30)
  const delart = lerIndiceEstudios(doc).find((e) => e.id === 'delart')
  assert.equal(delart.localizacao, 'Niterói')
  assert.equal(delart.logo, 'https://x/l.png', 'o que não veio fica como estava')
  doc = aplicarNoIndiceEstudios(doc, [{ id: 'dublavideo', remover: true }, { id: 'nova-casa', nome: 'Nova Casa' }], 40)
  assert.deepEqual(lerIndiceEstudios(doc).map((e) => e.id), ['delart', 'nova-casa', 'unidub'])
  assert.equal(doc.atualizadoEm, 40)
})

test('entrada: nome limpo e slug', () => {
  assert.equal(entradaDoEstudio({ nome: 'Álamo - SP' }).id, 'alamo')
  assert.equal(entradaDoEstudio({ nome: '' }), null)
})

test('títulos e vozes: entram pela rotina, ficam numa edição, índice antigo lê 0', () => {
  let doc = montarIndiceEstudios(docs, 10, { delart: { obras: 812, vozes: 140 } })
  assert.deepEqual(lerIndiceEstudios(doc).map((e) => [e.id, e.obras, e.vozes]), [['delart', 812, 140], ['dublavideo', 0, 0]])
  doc = aplicarNoIndiceEstudios(doc, [{ id: 'delart', localizacao: 'Niterói' }], 20)
  assert.equal(lerIndiceEstudios(doc).find((e) => e.id === 'delart').obras, 812, 'a edição não zera')
  assert.deepEqual(contagensDoIndice(doc).delart, { obras: 812, vozes: 140 })
  const antigo = { versao: 1, dados: JSON.stringify([['unidub', 'Unidub', '', '', '', 0]]) }
  assert.deepEqual(lerIndiceEstudios(antigo).map((e) => [e.obras, e.vozes]), [[0, 0]])
})
