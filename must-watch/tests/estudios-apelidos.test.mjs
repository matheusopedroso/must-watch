/*
 * Estúdio que mudou de nome ou foi juntado (21/12/2026): o cadastro antigo aponta para o atual (aliasDe), o índice
 * guarda os apelidos e a importação grava o nome atual (utils/indiceEstudios.js → estudioCanonico).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aplicarNoIndiceEstudios, estudioCanonico, lerApelidosEstudios, montarIndiceEstudios, lerIndiceEstudios, nomesAntigosDe } from '@/utils/indiceEstudios'

const docs = [
  { id: 'wan-marc', dados: { nome: 'Wan Marc' } },
  { id: 'wan-macher', dados: { nome: 'Wan Macher', desativado: true, aliasDe: 'wan-marc' } },
  { id: 'iyuno-brazil', dados: { nome: 'Iyuno Brazil', desativado: true, aliasDe: 'iyuno-brasil' } },
  { id: 'iyuno-brasil', dados: { nome: 'Iyuno Brasil' } },
  { id: 'antigo-sem-alias', dados: { nome: 'Antigo', desativado: true } },
]

test('o domingo monta o índice com os apelidos (só os desativados que apontam para alguém)', () => {
  const doc = montarIndiceEstudios(docs, 1)
  assert.deepEqual(lerIndiceEstudios(doc).map((e) => e.id), ['iyuno-brasil', 'wan-marc'])
  assert.deepEqual(lerApelidosEstudios(doc), { 'wan-macher': ['wan-marc', 'Wan Macher'], 'iyuno-brazil': ['iyuno-brasil', 'Iyuno Brazil'] })
})

test('a importação grava o nome atual: grafia, nome antigo, lixo da wiki e corrente de apelidos', () => {
  const doc = montarIndiceEstudios([...docs, { id: 'wm-antiga', dados: { nome: 'WM Antiga', desativado: true, aliasDe: 'wan-macher' } }], 1)
  const apelidos = lerApelidosEstudios(doc)
  const nomes = new Map(lerIndiceEstudios(doc).map((e) => [e.id, e.nome]))
  assert.equal(estudioCanonico('Wan Macher', apelidos, nomes), 'Wan Marc')
  assert.equal(estudioCanonico('WAN MACHER|direção_de_dublagem=X', apelidos, nomes), 'Wan Marc')
  assert.equal(estudioCanonico('WM Antiga', apelidos, nomes), 'Wan Marc')
  assert.equal(estudioCanonico('Iyuno Brazil', apelidos, nomes), 'Iyuno Brasil')
  assert.equal(estudioCanonico('Delart', apelidos, nomes), 'Delart') // sem apelido: fica
  assert.equal(estudioCanonico(null, apelidos, nomes), null)
})

test('apelido em círculo não trava', () => {
  const apelidos = { a: ['b', 'A'], b: ['a', 'B'] }
  assert.equal(typeof estudioCanonico('A', apelidos, new Map()), 'string')
})

test('o índice do meio da semana guarda os apelidos e aceita um novo; o que volta a ser ativo deixa de ser apelido', () => {
  let doc = montarIndiceEstudios(docs, 1)
  doc = aplicarNoIndiceEstudios(doc, [{ apelido: { de: 'universal-cinergia-dubbing', para: 'universal-cinergia', nome: 'Universal Cinergia Dubbing' } }], 2)
  assert.deepEqual(lerApelidosEstudios(doc)['universal-cinergia-dubbing'], ['universal-cinergia', 'Universal Cinergia Dubbing'])
  assert.ok(lerApelidosEstudios(doc)['wan-macher'])
  doc = aplicarNoIndiceEstudios(doc, [{ id: 'wan-macher', nome: 'Wan Macher' }], 3)
  assert.equal(lerApelidosEstudios(doc)['wan-macher'], undefined)
})

test('os nomes antigos de um estúdio (para o "antes: …" da página)', () => {
  const apelidos = lerApelidosEstudios(montarIndiceEstudios(docs, 1))
  assert.deepEqual(nomesAntigosDe('wan-marc', apelidos), ['Wan Macher'])
  assert.deepEqual(nomesAntigosDe('delart', apelidos), [])
})
