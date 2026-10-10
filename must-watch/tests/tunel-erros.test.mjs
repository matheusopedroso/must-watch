import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { conferir, lerCabecalho, HOST_SENTRY, TAMANHO_MAXIMO } = require('../functions/tunelErros.js')

const envelope = (cabecalho) => Buffer.from(`${JSON.stringify(cabecalho)}\n{"type":"event"}\n{}`)

test('túnel: lê o DSN da primeira linha do envelope', () => {
  const c = lerCabecalho(envelope({ dsn: 'https://abc@o123.ingest.us.sentry.io/456', sent_at: 'x' }))
  assert.equal(c.dsn, 'https://abc@o123.ingest.us.sentry.io/456')
})

test('túnel: corpo sem quebra de linha ou com JSON quebrado não passa', () => {
  assert.equal(lerCabecalho(Buffer.from('{"dsn":"x"}')), null, 'uma linha só não é envelope')
  assert.equal(lerCabecalho(Buffer.from('nao é json\n{}')), null)
  assert.equal(lerCabecalho(Buffer.from('\n{}')), null, 'primeira linha vazia')
})

test('túnel: só aceita host de ingestão do Sentry', () => {
  assert.ok(HOST_SENTRY.test('o4512227741335552.ingest.us.sentry.io'))
  assert.ok(HOST_SENTRY.test('o123.ingest.de.sentry.io'))
  // o que um atacante tentaria: usar o túnel como repassador para outro lugar
  assert.ok(!HOST_SENTRY.test('evil.com'))
  assert.ok(!HOST_SENTRY.test('o123.ingest.us.sentry.io.evil.com'))
  assert.ok(!HOST_SENTRY.test('sentry.io'))
})

test('túnel: envelope bom vira o endereço certo do Sentry', () => {
  const r = conferir(envelope({ dsn: 'https://abc@o4512227741335552.ingest.us.sentry.io/4512228575805440' }))
  assert.equal(r.destino, 'https://o4512227741335552.ingest.us.sentry.io/api/4512228575805440/envelope/')
  assert.equal(r.recusa, undefined)
})

test('túnel: recusa o que não deve repassar', () => {
  // o ataque óbvio: usar o nosso domínio como repassador para outro lugar
  assert.equal(conferir(envelope({ dsn: 'https://x@evil.com/1' })).recusa, 400)
  assert.equal(conferir(envelope({ dsn: 'https://x@o1.ingest.us.sentry.io.evil.com/1' })).recusa, 400)
  // projeto que não é número viraria caminho arbitrário na URL do Sentry
  assert.equal(conferir(envelope({ dsn: 'https://x@o1.ingest.us.sentry.io/../../algo' })).recusa, 400)
  assert.equal(conferir(envelope({ naoTemDsn: 1 })).recusa, 400)
  assert.equal(conferir(Buffer.from('')).recusa, 400)
  assert.equal(conferir(Buffer.alloc(TAMANHO_MAXIMO + 1)).recusa, 413, 'corpo gigante é cortado antes de qualquer trabalho')
})

test('túnel: o teto de tamanho é folgado para um evento real, mas existe', () => {
  const grande = Buffer.alloc(TAMANHO_MAXIMO + 1)
  assert.ok(grande.length > TAMANHO_MAXIMO)
  assert.ok(TAMANHO_MAXIMO >= 100 * 1024, 'evento com migalhas passa dos 100 KB sem ser abuso')
})
