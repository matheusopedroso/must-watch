import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MATIZES, iniciaisDe, matizDe, ondaDaVoz } from '@/utils/avatarVoz'

test('iniciais: primeira e última palavra, sem "de/da/dos" e sem o que está entre parênteses', () => {
  assert.equal(iniciaisDe('Mauro Ramos'), 'MR')
  assert.equal(iniciaisDe('Maria da Penha dos Santos'), 'MS')
  assert.equal(iniciaisDe('Carlos Gesteira (Dublador)'), 'CG')
  assert.equal(iniciaisDe('Xuxa'), 'X')
  assert.equal(iniciaisDe('élcio romar'), 'ÉR')
  assert.equal(iniciaisDe('  '), '')
  assert.equal(iniciaisDe(null), '')
})

test('cor e onda: sempre as mesmas para o mesmo nome, e diferentes entre nomes', () => {
  assert.ok(MATIZES.includes(matizDe('Mauro Ramos')))
  assert.equal(matizDe('Mauro Ramos'), matizDe('Mauro Ramos'))
  const a = ondaDaVoz('Mauro Ramos')
  assert.deepEqual(a, ondaDaVoz('Mauro Ramos'))
  assert.notDeepEqual(a, ondaDaVoz('Miriam Ficher'))
  assert.equal(a.length, 28)
  assert.ok(a.every((h) => h >= 0.18 && h <= 1))
  // mais alta no meio que nas pontas (a envoltória)
  const media = (l) => l.reduce((s, n) => s + n, 0) / l.length
  assert.ok(media(a.slice(10, 18)) > media([a[0], a[1], a.at(-1), a.at(-2)]))
})
