import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_BYTES_PADRAO, cacheDiario, diaDeHoje } from '../src/utils/cacheDiario.js'

/* um localStorage de mentira, para testar sem navegador */
function deposito(inicial = {}) {
  const dados = new Map(Object.entries(inicial))
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: (k) => dados.delete(k),
    tem: (k) => dados.has(k),
  }
}
const cheio = () => ({
  getItem: () => null,
  setItem: () => { throw new Error('QuotaExceeded') },
  removeItem: () => { throw new Error('QuotaExceeded') },
})

const hoje = Date.UTC(2026, 9, 11, 15)
const maisTarde = Date.UTC(2026, 9, 11, 23)
const amanha = Date.UTC(2026, 9, 12, 9)
const dados = { a: { n: 'Ana' }, b: { n: 'Beto' } }

test('guardou hoje, vale o dia inteiro', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  assert.equal(c.guardar(dados, hoje), true)
  assert.deepEqual(c.ler(hoje), dados)
  assert.deepEqual(c.ler(maisTarde), dados, 'mesmo dia, horas depois')
})

test('virou o dia: relê (uma leitura por aparelho por dia)', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  c.guardar(dados, hoje)
  assert.equal(c.ler(amanha), null)
})

test('nunca guardado volta null, sem explodir', () => {
  assert.equal(cacheDiario('x', { onde: deposito() }).ler(hoje), null)
})

test('documento que ainda não existe não é guardado', () => {
  // senão o índice montado hoje pelo admin só apareceria amanhã
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  assert.equal(c.guardar(null, hoje), false)
  assert.equal(c.guardar(undefined, hoje), false)
  assert.equal(onde.tem('x'), false)
})

test('lista vazia É um estado legítimo e fica guardada', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  assert.equal(c.guardar({}, hoje), true, 'ninguém desativado também é resposta')
  assert.deepEqual(c.ler(hoje), {})
})

test('documento grande demais não ocupa o aparelho', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde, maxBytes: 200 })
  const enorme = { nomes: 'a'.repeat(500) }
  assert.equal(c.guardar(enorme, hoje), false)
  assert.equal(onde.tem('x'), false, 'nem guarda pela metade')
  assert.equal(c.ler(hoje), null, 'quem é grande demais segue vindo do servidor')
})

test('o teto padrão cabe um índice de milhares de nomes', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  const indice = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`p${i}`, { n: `Pessoa ${i}` }]))
  assert.ok(JSON.stringify(indice).length < MAX_BYTES_PADRAO)
  assert.equal(c.guardar(indice, hoje), true)
})

test('cópia estragada no aparelho volta null em vez de quebrar a busca', () => {
  assert.equal(cacheDiario('x', { onde: deposito({ x: '{isso não é json' }) }).ler(hoje), null)
  assert.equal(cacheDiario('x', { onde: deposito({ x: 'null' }) }).ler(hoje), null)
  assert.equal(cacheDiario('x', { onde: deposito({ x: '{"dia":"hoje"}' }) }).ler(hoje), null, 'sem dados')
})

test('localStorage cheio ou bloqueado não derruba nada', () => {
  const c = cacheDiario('x', { onde: cheio() })
  assert.equal(c.guardar(dados, hoje), false)
  assert.equal(c.ler(hoje), null)
  assert.doesNotThrow(() => c.esquecer())
})

test('esquecer apaga a cópia (o admin mexeu no documento)', () => {
  const onde = deposito()
  const c = cacheDiario('x', { onde })
  c.guardar(dados, hoje)
  c.esquecer()
  assert.equal(c.ler(hoje), null)
})

test('cada chave tem a própria cópia', () => {
  const onde = deposito()
  const a = cacheDiario('a', { onde })
  const b = cacheDiario('b', { onde })
  a.guardar({ quem: 'a' }, hoje)
  b.guardar({ quem: 'b' }, hoje)
  assert.deepEqual(a.ler(hoje), { quem: 'a' })
  assert.deepEqual(b.ler(hoje), { quem: 'b' })
})

test('o dia é o mesmo critério dos outros índices do app', () => {
  assert.equal(diaDeHoje(hoje), new Date(hoje).toDateString())
  assert.equal(diaDeHoje(hoje), diaDeHoje(maisTarde))
  assert.notEqual(diaDeHoje(hoje), diaDeHoje(amanha))
})
