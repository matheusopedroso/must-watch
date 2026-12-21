import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import borda, { apiDublagem } from '../cloudflare/borda.js'

const rest = readFileSync(new URL('./fixtures/dublagem-filme-37247-rest.json', import.meta.url), 'utf8')
const BASE = 'https://mustwatch.com.br'
const env = { API_CHAVES: 'chave-tv, chave-parceiro' }

function cenario({ status = 200, corpo = rest } = {}) {
  const pedidos = []
  const guardadas = new Map()
  const cache = { match: async (r) => guardadas.get(r.url)?.clone(), put: async (r, resp) => { guardadas.set(r.url, resp) } }
  const buscar = async (url) => { pedidos.push(url); return new Response(status === 200 ? corpo : '', { status }) }
  return { pedidos, guardadas, opcoes: { buscar, cache, esperar: (p) => p, env } }
}
const pedido = (caminho, init = {}) => new Request(`${BASE}${caminho}`, init)
const comChave = (chave) => ({ headers: { authorization: `Bearer ${chave}` } })

test('sem o segredo no Worker, a API fica desligada (503) e não lê nada', async () => {
  const c = cenario()
  const r = await apiDublagem(pedido('/api/v1/movie/37247/dubbing', comChave('x')), { ...c.opcoes, env: {} })
  assert.equal(r.status, 503)
  assert.equal((await r.json()).error, 'api_disabled')
  assert.equal(c.pedidos.length, 0)
})

test('sem chave ou com chave errada: 401, sem ler o banco', async () => {
  const c = cenario()
  assert.equal((await apiDublagem(pedido('/api/v1/movie/37247/dubbing'), c.opcoes)).status, 401)
  assert.equal((await apiDublagem(pedido('/api/v1/movie/37247/dubbing', comChave('chave-tv2')), c.opcoes)).status, 401)
  assert.equal((await apiDublagem(pedido('/api/v1/movie/37247/dubbing', comChave('')), c.opcoes)).status, 401)
  assert.equal(c.pedidos.length, 0)
})

test('OPTIONS (o navegador antes do GET): 204 com CORS', async () => {
  const r = await apiDublagem(pedido('/api/v1/movie/37247/dubbing', { method: 'OPTIONS' }), cenario().opcoes)
  assert.equal(r.status, 204)
  assert.equal(r.headers.get('access-control-allow-origin'), '*')
  assert.match(r.headers.get('access-control-allow-headers'), /authorization/i)
})

test('200: JSON da v1, CORS, cópia privada de 1 h; lê pela mesma cópia de /dados/doc (a 2ª não busca)', async () => {
  const c = cenario()
  const r = await apiDublagem(pedido('/api/v1/movie/37247/dubbing', comChave('chave-parceiro')), c.opcoes)
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('access-control-allow-origin'), '*')
  assert.equal(r.headers.get('cache-control'), 'private, max-age=3600')
  const corpo = await r.json()
  assert.equal(corpo.id, 37247)
  assert.equal(corpo.media_type, 'movie')
  assert.equal(corpo.cast.length, 15)
  assert.equal(c.pedidos.length, 1)
  assert.match(c.pedidos[0], /documents\/dublagens\/filme(:|%3A)37247/)
  assert.ok(c.guardadas.has(`${BASE}/dados/doc/dublagens/filme:37247`), 'a cópia é a mesma do site')
  await apiDublagem(pedido('/api/v1/movie/37247/dubbing', comChave('chave-tv')), c.opcoes)
  assert.equal(c.pedidos.length, 1)
})

test('série: tv → serie:{id}', async () => {
  const c = cenario()
  const r = await apiDublagem(pedido('/api/v1/tv/1399/dubbing', comChave('chave-tv')), c.opcoes)
  assert.equal(r.status, 200)
  assert.match(c.pedidos[0], /dublagens\/serie(:|%3A)1399/)
  assert.equal((await r.json()).media_type, 'tv')
})

test('obra sem dublagem: 404; caminho fora do formato: 404; Firestore fora: 502', async () => {
  assert.equal((await apiDublagem(pedido('/api/v1/movie/1/dubbing', comChave('chave-tv')), cenario({ status: 404 }).opcoes)).status, 404)
  assert.equal((await apiDublagem(pedido('/api/v1/movie/1/dubbing', comChave('chave-tv')), cenario({ corpo: JSON.stringify({ fields: {} }) }).opcoes)).status, 404)
  for (const caminho of ['/api/v1/movie/abc/dubbing', '/api/v1/person/1/dubbing', '/api/v2/movie/1/dubbing', '/api/v1/movie/1']) {
    assert.equal((await apiDublagem(pedido(caminho, comChave('chave-tv')), cenario().opcoes)).status, 404, caminho)
  }
  assert.equal((await apiDublagem(pedido('/api/v1/movie/1/dubbing', comChave('chave-tv')), cenario({ status: 500 }).opcoes)).status, 502)
  assert.equal((await apiDublagem(pedido('/api/v1/movie/1/dubbing', { ...comChave('chave-tv'), method: 'POST' }), cenario().opcoes)).status, 405)
})

test('o Worker manda /api/v1/ para a API', async () => {
  const r = await borda.fetch(pedido('/api/v1/movie/1/dubbing'), {}, { waitUntil: () => {} })
  assert.equal(r.status, 503)
})
