/* A ficha relida numa obra já importada (utils/fichaNaObra.js), com a página real do One Piece */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { casarPelasVozes } from '@/utils/fichaNaObra'
import { completarDaFicha } from '@/utils/personagemDublado'

const linhas = [
  { personagem: 'Nami', original: 'Akemi Okamura', dubladores: [{ nome: 'Tatiane Keplmair' }, { nome: 'Rodrigo Horta', papel: 'Gonbe' }] },
  { personagem: 'Nami', original: 'Wakana Yamazaki', dubladores: [{ nome: 'Tatiane Keplmair' }, { nome: 'Priscila Franco', papel: 'Nojiko' }, { nome: 'Duda Chantre', papel: 'Nojiko' }] },
  { personagem: 'Ninguém', original: 'X', dubladores: [{ nome: 'Fora da Obra' }] },
]
const atores = {
  90133: { lista: [{ nome: 'Tatiane Keplmair' }, { nome: 'Rodrigo Horta', papel: 'Gonbe' }] },
  87582: { lista: [{ nome: 'Tatiane Keplmair' }, { nome: 'Priscila Franco' }, { nome: 'Duda Chantre' }] },
}

test('cada linha vai para o ator com mais dubladores em comum (a Tatiane está nos dois)', () => {
  const c = casarPelasVozes(linhas, atores)
  assert.deepEqual(c.map((x) => x.ator.id), ['90133', '87582'])
})

test('com a ficha casada, o papel que faltava entra (a Nojiko da seiyū da Nami criança)', () => {
  const r = completarDaFicha(casarPelasVozes(linhas, atores), atores)
  assert.equal(r.papeis, 2)
  assert.deepEqual(r.listas[87582].map((d) => d.papel || null), [null, 'Nojiko', 'Nojiko'])
  assert.equal(r.listas[90133], undefined) // o Rodrigo já tinha o papel
})
