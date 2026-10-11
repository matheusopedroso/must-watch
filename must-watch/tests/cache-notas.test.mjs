import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_NOTAS,
  NOTAS_CHAVE,
  NOTAS_VALIDADE_MS,
  guardarNota,
  lerNota,
} from '../src/utils/cacheNotas.js'

/* um localStorage de mentira, para testar sem navegador */
function deposito(inicial = null) {
  const dados = new Map(inicial ? [[NOTAS_CHAVE, inicial]] : [])
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    bruto: () => JSON.parse(dados.get(NOTAS_CHAVE) || '{}'),
  }
}
const cheio = () => ({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded') } })
const nota = { imdb: '8.5', votosImdb: 1000, rottenTomatoes: 92 }
const agora = Date.UTC(2026, 9, 11)

test('guardar e ler de volta', () => {
  const onde = deposito()
  assert.equal(guardarNota('tt1', nota, agora, onde), true)
  assert.deepEqual(lerNota('tt1', agora, onde), nota)
})

test('dentro dos 7 dias vale; um minuto depois, pergunta de novo', () => {
  const onde = deposito()
  guardarNota('tt1', nota, agora, onde)
  assert.deepEqual(lerNota('tt1', agora + NOTAS_VALIDADE_MS - 60_000, onde), nota, 'quase vencendo')
  assert.equal(lerNota('tt1', agora + NOTAS_VALIDADE_MS, onde), null, 'venceu')
  assert.equal(lerNota('tt1', agora + NOTAS_VALIDADE_MS * 2, onde), null)
})

test('título que nunca foi guardado não inventa nota', () => {
  const onde = deposito()
  assert.equal(lerNota('tt-nao-existe', agora, onde), null)
  assert.equal(lerNota('', agora, onde), null)
  assert.equal(lerNota(null, agora, onde), null)
})

test('o teto corta as mais antigas, não as mais novas', () => {
  const onde = deposito()
  for (let i = 0; i < MAX_NOTAS + 20; i += 1) guardarNota(`tt${i}`, { imdb: String(i) }, agora + i, onde)
  const guardadas = Object.keys(onde.bruto())
  assert.equal(guardadas.length, MAX_NOTAS)
  assert.deepEqual(lerNota(`tt${MAX_NOTAS + 19}`, agora + MAX_NOTAS + 19, onde), { imdb: String(MAX_NOTAS + 19) })
  assert.ok(guardadas.includes(`tt${MAX_NOTAS + 19}`), 'a mais nova ficou')
  assert.ok(!guardadas.includes('tt0'), 'a mais antiga saiu')
})

test('localStorage cheio não derruba a tela do título', () => {
  assert.equal(guardarNota('tt1', nota, agora, cheio()), false)
  assert.equal(lerNota('tt1', agora, cheio()), null)
})

test('JSON estragado no aparelho volta vazio em vez de explodir', () => {
  assert.equal(lerNota('tt1', agora, deposito('{isso não é json')), null)
  assert.equal(lerNota('tt1', agora, deposito('[1,2,3]')), null, 'lista no lugar do objeto')
  assert.equal(lerNota('tt1', agora, deposito('{"tt1":"texto solto"}')), null)
  assert.equal(lerNota('tt1', agora, deposito('{"tt1":{"valor":{}}}')), null, 'sem data = sem validade')
})

test('resposta vazia não é guardada (o título ainda não tem notas no OMDb)', () => {
  const onde = deposito()
  assert.equal(guardarNota('tt1', null, agora, onde), false)
  assert.equal(guardarNota('tt1', undefined, agora, onde), false)
  assert.deepEqual(onde.bruto(), {})
})

test('guardar de novo atualiza a data, sem duplicar', () => {
  const onde = deposito()
  guardarNota('tt1', nota, agora, onde)
  guardarNota('tt1', { imdb: '9.0' }, agora + 1000, onde)
  assert.equal(Object.keys(onde.bruto()).length, 1)
  assert.deepEqual(lerNota('tt1', agora + 1000, onde), { imdb: '9.0' })
})
