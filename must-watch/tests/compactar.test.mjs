import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import zlib from 'node:zlib'

const require = createRequire(import.meta.url)
const { comCompactacao, metodoAceito } = require('../functions/compactar.js')

function resposta() {
  const cabecalhos = {}
  const res = { enviado: null, set: (k, v) => { cabecalhos[k] = v }, send(corpo) { this.enviado = corpo; return this } }
  return { res, cabecalhos }
}

test('compactar: escolhe brotli, depois gzip, respeitando q=0', () => {
  assert.equal(metodoAceito('gzip, deflate, br'), 'br')
  assert.equal(metodoAceito('gzip;q=1.0, br;q=0'), 'gzip')
  assert.equal(metodoAceito('identity'), '')
  assert.equal(metodoAceito(undefined), '')
})

test('compactar: o HTML sai em brotli com Content-Encoding e Vary; o vazio sai cru', () => {
  const html = '<p>Must Watch</p>'.repeat(200)
  const { res, cabecalhos } = resposta()
  comCompactacao({ headers: { 'accept-encoding': 'gzip, br' } }, res)
  res.send(html)
  assert.equal(cabecalhos.Vary, 'Accept-Encoding')
  assert.equal(cabecalhos['Content-Encoding'], 'br')
  assert.ok(res.enviado.length < html.length / 5)
  assert.equal(zlib.brotliDecompressSync(res.enviado).toString(), html)

  const vazio = resposta()
  comCompactacao({ headers: { 'accept-encoding': 'br' } }, vazio.res)
  vazio.res.send('')
  assert.equal(vazio.res.enviado, '')
  assert.equal(vazio.cabecalhos['Content-Encoding'], undefined)
})

test('compactar: sem suporte, sai como veio (só com o Vary)', () => {
  const { res, cabecalhos } = resposta()
  comCompactacao({ headers: {} }, res)
  res.send('x'.repeat(5000))
  assert.equal(res.enviado.length, 5000)
  assert.equal(cabecalhos['Content-Encoding'], undefined)
  assert.equal(cabecalhos.Vary, 'Accept-Encoding')
})
