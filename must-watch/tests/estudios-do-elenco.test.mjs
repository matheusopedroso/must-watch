/* Filtro de estúdio do Elenco (utils/estudiosDoElenco.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { doEstudio, estudiosDoDublador, estudiosDoElenco } from '@/utils/estudiosDoElenco'

const dub = {
  1: [{ nome: 'Wendel Bezerra', estudio: 'Unidub' }],
  2: [{ nome: 'Marco Ribeiro', estudio: 'Herbert Richers' }, { nome: 'Wendel Bezerra', estudio: 'Unidub' }],
  3: [{ nome: 'Fulano', estudio: 'Unidub', estudios: [{ nome: 'Unidub' }, { nome: 'Álamo' }] }],
  4: [{ nome: 'Sem estúdio', estudio: null }],
}
const dubladoresDe = (a) => dub[a.id] || []
const elenco = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 1 }]

test('os estúdios de um dublador: o principal e os outros, limpos e sem repetir', () => {
  assert.deepEqual(estudiosDoDublador(dub[3][0]), ['Unidub', 'Álamo'])
  assert.deepEqual(estudiosDoDublador({ estudio: 'Delart (1ª-4ª)' }), ['Delart'])
  assert.deepEqual(estudiosDoDublador({ estudio: '?' }), [])
  assert.deepEqual(estudiosDoDublador(null), [])
})

test('os estúdios da obra: do que dublou mais personagens ao que dublou menos; ator repetido conta 1×', () => {
  assert.deepEqual(estudiosDoElenco(elenco, dubladoresDe), [
    { nome: 'Unidub', total: 3 },
    { nome: 'Álamo', total: 1 },
    { nome: 'Herbert Richers', total: 1 },
  ])
})

test('as vozes adicionais também contam', () => {
  const r = estudiosDoElenco([{ id: 4 }], dubladoresDe, [{ nome: 'X', estudio: 'Delart' }, { nome: 'Y', estudio: 'Delart' }])
  assert.deepEqual(r, [{ nome: 'Delart', total: 2 }])
})

test('filtrar: "" é todos; um estúdio deixa só quem gravou nele (inclusive quem gravou em mais de um)', () => {
  assert.equal(doEstudio(dub[2], '').length, 2)
  assert.deepEqual(doEstudio(dub[2], 'Herbert Richers').map((d) => d.nome), ['Marco Ribeiro'])
  assert.deepEqual(doEstudio(dub[3], 'Álamo').map((d) => d.nome), ['Fulano'])
  assert.deepEqual(doEstudio(dub[4], 'Unidub'), [])
  assert.deepEqual(doEstudio(undefined, 'Unidub'), [])
})
