/* Obras com a versão trocada pela importação antiga (utils/versoesTrocadas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consertarVersoes, versoesTrocadas } from '@/utils/versoesTrocadas'

// a wiki trouxe Delart (v1); a ficha colada da UniDub trocou a v1 inteira
const ESTRAGADA = { versoes: [{ id: 'v1', estudio: 'UniDub', traducao: 'Fulano' }] }
const ATORES = {
  1: { lista: [{ nome: 'Mauro Ramos', estudio: 'Delart', versoes: ['v1'] }, { nome: 'Novo', estudio: 'UniDub', versoes: ['v1'] }] },
  2: { lista: [{ nome: 'Outro', estudio: 'DELART - 1ª', versoes: [] }] },
  3: { lista: [{ nome: 'Só UniDub', estudio: 'UniDub' }] },
}

test('versoesTrocadas: o estúdio do dublador que sumiu da ficha', () => {
  assert.deepEqual(versoesTrocadas(ATORES, ESTRAGADA), [{ estudio: 'Delart', vozes: 2 }])
  // obra sã, ficha sem estúdio, dublador dividido entre estúdios, série com dois estúdios na versão
  assert.deepEqual(versoesTrocadas(ATORES, { versoes: [{ id: 'v1', estudio: 'Delart' }, { id: 'v2', estudio: 'UniDub' }] }), [])
  assert.deepEqual(versoesTrocadas(ATORES, { versoes: [{ id: 'v1', direcao: 'X' }] }), [])
  assert.deepEqual(versoesTrocadas({ 1: { lista: [{ estudio: 'Delart', estudios: [{ nome: 'Delart' }, { nome: 'UniDub' }] }] } }, ESTRAGADA), [])
  assert.deepEqual(versoesTrocadas(ATORES, { versoes: [{ id: 'v1', estudio: 'UniDub / Delart (6ª Temporada)' }] }), [])
  assert.deepEqual(versoesTrocadas(ATORES, null), [])
  // o mesmo estúdio escrito diferente não é troca
  assert.deepEqual(versoesTrocadas({ 1: { lista: [{ estudio: 'Herbert Richers' }, { estudio: 'Delart' }] } }, { versoes: [{ id: 'v1', estudio: 'Herbert Richers S.A.' }, { id: 'v2', estudio: 'Delart Rio' }] }), [])
})

test('consertarVersoes: o estúdio volta como versão própria e os dubladores apontam para ela', () => {
  const r = consertarVersoes(ATORES, ESTRAGADA)
  assert.deepEqual(r.ficha.versoes, [{ id: 'v1', estudio: 'UniDub', traducao: 'Fulano' }, { id: 'v2', estudio: 'Delart' }])
  assert.deepEqual(Object.keys(r.atores), ['1', '2']) // o 3 não muda
  assert.deepEqual(r.atores[1].map((d) => d.versoes), [['v2'], ['v1']])
  assert.deepEqual(r.atores[2][0].versoes, ['v2'])
  assert.deepEqual([r.estudios, r.vozes], [['Delart'], 2])
  assert.equal(consertarVersoes(ATORES, r.ficha), null) // consertada não aparece de novo
})
