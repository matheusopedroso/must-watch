/* O papel do dublador na obra (utils/papelDublador.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { papelDe, papelDaObservacao, separarPapel, personagemDoDublador } from '@/utils/papelDublador'

test('lê o campo e o formato antigo ("como X" na observação)', () => {
  assert.equal(papelDe({ papel: 'Saldeath' }), 'Saldeath')
  assert.equal(papelDe({ observacao: 'criança; como Gonbe' }), 'Gonbe')
  assert.equal(papelDe({ observacao: 'criança' }), '')
  assert.equal(papelDaObservacao(null), '')
  assert.equal(personagemDoDublador({}, 'Roronoa Zoro'), 'Roronoa Zoro')
  assert.equal(personagemDoDublador({ papel: 'Saldeath' }, 'Roronoa Zoro'), 'Saldeath')
})

test('para gravar: o "como X" vira o papel e a observação que só repetia o papel some', () => {
  assert.deepEqual(separarPapel({ observacao: 'como Saldeath' }), { papel: 'Saldeath', observacao: null })
  assert.deepEqual(separarPapel({ observacao: 'criança; como Gonbe' }), { papel: 'Gonbe', observacao: 'criança' })
  assert.deepEqual(separarPapel({ papel: 'Saldeath', observacao: 'Saldeath' }), { papel: 'Saldeath', observacao: null })
  assert.deepEqual(separarPapel({ observacao: 'Versão Estendida' }), { papel: null, observacao: 'Versão Estendida' })
  assert.deepEqual(separarPapel({}), { papel: null, observacao: null })
})
