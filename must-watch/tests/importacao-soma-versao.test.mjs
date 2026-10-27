/*
 * Importar numa obra que já tem dublagem: a versão nova SOMA (utils/listaImportacao.js →
 * entradasDaImportacao). Antes, a ficha importada trocava a anterior e o estúdio da wiki sumia.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entradasDaImportacao } from '@/utils/listaImportacao'
import { versoesDoDublador } from '@/utils/versoesDublagem'

const WIKI = { versoes: [{ id: 'v1', estudio: 'Delart', ano: '2011' }] }
const antigo = { id: null, local: 'mauro', nome: 'Mauro Ramos', estudio: 'Delart', versoes: [] }
const novo = { id: null, nome: 'Ricardo Juarez', versoes: [] }

test('ficha colada de outro estúdio: entra como 2ª versão; quem era da wiki continua na 1ª', () => {
  const linhas = [{ ator: { id: 1 }, existentes: [antigo], dubladores: [novo], novos: [novo], origem: 'ficha' }]
  const { entradas, ficha } = entradasDaImportacao(linhas, 'UniDub', { versoes: [{ id: 'v1', traducao: 'Fulano' }] }, WIKI)
  assert.deepEqual(ficha.versoes.map((v) => [v.id, v.estudio]), [['v1', 'Delart'], ['v2', 'UniDub']])
  const [velho, chegou] = entradas[0].lista
  assert.deepEqual(velho.versoes, ['v1'])
  assert.deepEqual(chegou.versoes, ['v2'])
  assert.equal(chegou.estudio, 'UniDub')
  assert.deepEqual(versoesDoDublador(velho, ficha.versoes), ['v1'])
})

test('a mesma pessoa nas duas dublagens fica nas duas versões', () => {
  const mesmo = { ...antigo, versoes: [] }
  const linhas = [{ ator: { id: 1 }, existentes: [antigo], dubladores: [mesmo], novos: [], origem: 'ficha' }]
  const { entradas } = entradasDaImportacao(linhas, 'UniDub', { versoes: [{ id: 'v1', estudio: 'UniDub' }] }, WIKI)
  assert.deepEqual(entradas[0].lista[0].versoes, ['v1', 'v2'])
  assert.equal(entradas[0].lista[0].estudio, 'Delart') // o estúdio gravado não é trocado
})

test('reimportar a mesma página da wiki não cria versão nova; sem ficha, nada muda na ficha', () => {
  const linhas = [{ ator: { id: 1 }, existentes: [antigo], dubladores: [], novos: [], origem: 'wiki' }]
  assert.equal(entradasDaImportacao(linhas, 'Delart', WIKI, WIKI).ficha.versoes.length, 1)
  const semFicha = entradasDaImportacao(linhas, 'Delart', null, WIKI)
  assert.equal(semFicha.ficha, null)
  assert.deepEqual(semFicha.entradas[0].lista[0], antigo)
})
