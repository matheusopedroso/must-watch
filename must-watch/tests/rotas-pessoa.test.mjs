import { test } from 'node:test'
import assert from 'node:assert/strict'
import { irPara, rotaEstudio, rotaPessoa } from '../src/utils/rotasPessoa.js'
import { idDaPessoa, idLocalDe } from '../src/utils/pessoaLocal.js'

test('rotaPessoa: com id monta a rota; sem id (vazio, null, "undefined", 0) volta null', () => {
  assert.deepEqual(rotaPessoa(123), { name: 'ator', params: { id: '123' } })
  assert.deepEqual(rotaPessoa('mw-marcio-simoes', { aba: 'dublados' }), { name: 'ator', params: { id: 'mw-marcio-simoes' }, query: { aba: 'dublados' } })
  assert.deepEqual(rotaPessoa(5, null, 'diretor'), { name: 'diretor', params: { id: '5' } })
  for (const vazio of [null, undefined, '', '  ', 'undefined', 'null', 0, Number.NaN]) assert.equal(rotaPessoa(vazio), null)
})

test('rotaEstudio e irPara: sem rota não navega', () => {
  assert.deepEqual(rotaEstudio('delart'), { name: 'estudio', params: { id: 'delart' } })
  assert.equal(rotaEstudio(''), null)
  const feitos = []
  const router = { push: (r) => feitos.push(['push', r]), replace: (r) => feitos.push(['replace', r]) }
  assert.equal(irPara(router, null), false)
  assert.equal(irPara(router, rotaEstudio('x'), true), true)
  assert.deepEqual(feitos, [['replace', { name: 'estudio', params: { id: 'x' } }]])
})

test('idLocalDe: nome sem letra do nosso alfabeto ganha id estável (antes ficava null)', () => {
  assert.equal(idLocalDe('Márcio Simões'), 'mw-marcio-simoes')
  const japones = idLocalDe('朝倉あき')
  assert.match(japones, /^mw-u-[a-z0-9]{1,7}$/)
  assert.equal(idLocalDe('朝倉 あき'), japones) // espaço não muda a pessoa
  assert.notEqual(idLocalDe('Тимур'), japones)
  assert.match(idLocalDe('Тимур'), /^mw-[a-z0-9-]{1,87}$/) // passa na conferência do servidor
  assert.equal(idLocalDe('— · —'), null)
  assert.equal(idDaPessoa({ nome: '朝倉あき' }), japones)
})
