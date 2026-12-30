import test from 'node:test'
import assert from 'node:assert/strict'
import { lerNomeAntigo, nomesAntigosLimpos } from '@/utils/nomeEstudio'

test('nome antigo com período: "Tecnisom (1980-1995)" guarda o período com travessão', () => {
  assert.deepEqual(lerNomeAntigo('Tecnisom (1980-1995)'), { nome: 'Tecnisom', periodo: '1980–1995', texto: 'Tecnisom (1980–1995)' })
  assert.deepEqual(lerNomeAntigo('Rivaton'), { nome: 'Rivaton', periodo: '', texto: 'Rivaton' })
  assert.equal(lerNomeAntigo('  '), null)
})

test('nomesAntigosLimpos: um por estúdio, o com período ganha; aceita texto com um por linha', () => {
  assert.deepEqual(nomesAntigosLimpos(['Tecnisom', 'Rivaton', 'Tecnisom (1980 - 1995)']), ['Tecnisom (1980–1995)', 'Rivaton'])
  assert.deepEqual(nomesAntigosLimpos('Rivaton (1970–1980)\n\nDe La Riva Studios\n'), ['Rivaton (1970–1980)', 'De La Riva Studios'])
  assert.deepEqual(nomesAntigosLimpos(null), [])
})
