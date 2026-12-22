/* O ano da dublagem na prévia (utils/anoDasVersoes.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anoValido, chavesDasVersoes, comAnosDigitados, fichaDoAnoNovo, versoesDaPrevia } from '@/utils/anoDasVersoes'

test('ano das versões: as cadastradas e as que as fontes trazem, juntas como na gravação', () => {
  const atual = { versoes: [{ id: 'v1', estudio: 'Herbert Richers', ano: '1990' }] }
  const fontes = [
    { id: 'wiki', resultado: { ficha: { versoes: [{ id: 'v1', estudio: 'Herbert Richers' }, { id: 'v2', estudio: 'Delart' }] } } },
    { id: 'dublanet', resultado: { ficha: { versoes: [{ id: 'v1', estudio: 'Unidub', ano: '2020' }] } } },
  ]
  const v = versoesDaPrevia(atual, fontes)
  assert.deepEqual(v.map((x) => [x.estudio, x.ano, x.de]), [['Herbert Richers', '1990', 'cadastrada'], ['Delart', null, 'wiki'], ['Unidub', '2020', 'dublanet']])
  assert.deepEqual(versoesDaPrevia(null, [{ id: 'wiki', resultado: { ficha: null } }]), [{ chave: 'nova', estudio: null, ano: null, de: 'nova' }])
})

test('ano das versões: a chave não depende da posição de outras versões', () => {
  assert.deepEqual(chavesDasVersoes([{ estudio: 'Delart' }, { estudio: 'delart' }, { estudio: '' }]), ['delart#1', 'delart#2', '-#1'])
})

test('ano das versões: o ano digitado entra só onde faltava, e só um ano possível', () => {
  const hoje = new Date('2026-12-22T12:00:00')
  assert.equal(anoValido('2005', hoje), '2005')
  assert.equal(anoValido('2027', hoje), '2027')
  assert.equal(anoValido('2028', hoje), null)
  assert.equal(anoValido('1900', hoje), null)
  assert.equal(anoValido('05', hoje), null)
  const ficha = { versoes: [{ id: 'v1', estudio: 'Delart', ano: '1999' }, { id: 'v2', estudio: 'Unidub' }] }
  const r = comAnosDigitados(ficha, { 'delart#1': '2001', 'unidub#1': '2015' })
  assert.equal(r.mudou, true)
  assert.deepEqual(r.ficha.versoes.map((v) => v.ano), ['1999', '2015']) // o gravado não é trocado
  assert.equal(comAnosDigitados(ficha, { 'unidub#1': 'abc' }).mudou, false)
  assert.deepEqual(fichaDoAnoNovo('Álamo', '2010'), { versoes: [{ estudio: 'Álamo', ano: '2010' }] })
  assert.equal(fichaDoAnoNovo('Álamo', ''), null)
})
