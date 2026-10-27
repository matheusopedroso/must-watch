/* Restaurar o índice dos dubladores pela cópia de domingo (functions/restaurarIndice.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { planoDeRestauracao } = require('../functions/restaurarIndice.js')
const chaveDe = (d) => (d?.id ? String(d.id) : d?.local)

test('volta só o que sumiu e que a obra ainda confirma; o de hoje fica', () => {
  const copia = {
    1996790: { nome: 'Mauro Ramos', obras: {
      'filme:1248832|1230': { chave: 'filme:1248832', titulo: 'Digger' },
      'filme:920|1230': { chave: 'filme:920', titulo: 'Carros' },
      'filme:1|9': { chave: 'filme:1', titulo: 'Tirado depois de domingo' },
      'serie:21755|4064267': { chave: 'serie:21755', titulo: 'Trato Feito (versão de domingo)' },
    } },
  }
  const atuais = { 1996790: { obras: { 'serie:21755|4064267': { chave: 'serie:21755', titulo: 'Trato Feito' } } } }
  const obras = {
    'filme:1248832': { atores: { 1230: { lista: [{ id: 1996790, nome: 'Mauro Ramos' }] } } },
    'filme:920': { atores: { 1230: { lista: [{ id: 1996790, nome: 'Mauro Ramos' }, { local: 'mw-x', nome: 'X' }] } } },
    'filme:1': { atores: { 9: { lista: [{ id: 555, nome: 'Outra pessoa' }] } } },
    'serie:21755': { atores: { 4064267: { lista: [{ id: 1996790 }] } } },
  }
  const plano = planoDeRestauracao(copia, atuais, obras, chaveDe)
  assert.deepEqual(Object.keys(plano.porDublador['1996790']).sort(), ['filme:1248832|1230', 'filme:920|1230'])
  assert.equal(plano.entradas, 2)
  assert.equal(plano.descartadas, 1)
  assert.deepEqual(planoDeRestauracao({}, atuais, obras, chaveDe), { porDublador: {}, entradas: 0, descartadas: 0 })
})
