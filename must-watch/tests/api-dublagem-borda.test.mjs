import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import borda, { apiDublagem } from '../cloudflare/borda.js'
import { caminhoDoDocumento } from '../src/utils/dadosPublicos.js'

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
  assert.ok(c.guardadas.has(`${BASE}${caminhoDoDocumento('dublagens', 'filme:37247')}`), 'a cópia é a mesma do site (o mesmo endereço que o app pede)')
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

// ---- /api/v1/voice_actor/{id} ----
const restElza = readFileSync(new URL('./fixtures/dublador-elza-martins-rest.json', import.meta.url), 'utf8')
const campo = (v) => (typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v })
const parte = (n, chaves) => JSON.stringify({ name: `x/partes/${n}`, fields: { obras: { mapValue: { fields: Object.fromEntries(chaves.map((c) => [c, { mapValue: { fields: { estudio: campo('Delart') } } }])) } } } })
const dividido = JSON.stringify({ fields: { nome: campo('Mauro Ramos'), partes: campo(3), falecido: { booleanValue: false } } })

function cenarioDublador() {
  const pedidos = []
  const guardadas = new Map()
  const cache = { match: async (r) => guardadas.get(r.url)?.clone(), put: async (r, resp) => { guardadas.set(r.url, resp) } }
  const buscar = async (url) => {
    pedidos.push(url)
    if (/dubladores\/mw-elza-martins\?/.test(url)) return new Response(restElza, { status: 200 })
    if (/dubladores\/1996790\/partes\/(\d)\?/.test(url)) { const n = Number(/partes\/(\d)/.exec(url)[1]); return new Response(parte(n, [`filme:${100 + n}|7`]), { status: 200 }) }
    if (/dubladores\/1996790\?/.test(url)) return new Response(dividido, { status: 200 })
    return new Response('', { status: 404 })
  }
  return { pedidos, guardadas, opcoes: { buscar, cache, esperar: (p) => p, env } }
}

test('voice_actor: dublador não dividido numa página; pela mesma cópia do site', async () => {
  const c = cenarioDublador()
  const r = await apiDublagem(pedido('/api/v1/voice_actor/mw-elza-martins', comChave('chave-tv')), c.opcoes)
  assert.equal(r.status, 200)
  const corpo = await r.json()
  assert.equal(corpo.name, 'Elza Martins')
  assert.equal(corpo.works.length, 120)
  assert.equal(corpo.total_pages, 1)
  assert.ok(c.guardadas.has(`${BASE}${caminhoDoDocumento('dubladores', 'mw-elza-martins')}`))
  assert.equal((await apiDublagem(pedido('/api/v1/voice_actor/mw-elza-martins?page=2', comChave('chave-tv')), c.opcoes)).status, 404)
})

test('voice_actor: dividido → uma parte por página (só a pedida é lida), com cópia', async () => {
  const c = cenarioDublador()
  const r = await apiDublagem(pedido('/api/v1/voice_actor/1996790?page=2', comChave('chave-tv')), c.opcoes)
  assert.equal(r.status, 200)
  const corpo = await r.json()
  assert.deepEqual([corpo.page, corpo.total_pages, corpo.works.map((w) => w.id)], [2, 3, [101]])
  assert.equal(c.pedidos.filter((u) => /partes\//.test(u)).length, 1)
  await apiDublagem(pedido('/api/v1/voice_actor/1996790?page=2', comChave('chave-tv')), c.opcoes)
  assert.equal(c.pedidos.length, 2, 'a 2ª chamada sai das cópias')
  assert.equal((await (await apiDublagem(pedido('/api/v1/voice_actor/1996790', comChave('chave-tv')), c.opcoes)).json()).page, 1)
})

test('voice_actor: página inválida, id fora do formato, pessoa inexistente e sem chave', async () => {
  const c = cenarioDublador()
  for (const q of ['?page=0', '?page=4', '?page=x']) assert.equal((await apiDublagem(pedido(`/api/v1/voice_actor/1996790${q}`, comChave('chave-tv')), c.opcoes)).status, 404, q)
  assert.equal((await apiDublagem(pedido('/api/v1/voice_actor/../x', comChave('chave-tv')), c.opcoes)).status, 404)
  assert.equal((await apiDublagem(pedido('/api/v1/voice_actor/Mw-X', comChave('chave-tv')), c.opcoes)).status, 404)
  assert.equal((await apiDublagem(pedido('/api/v1/voice_actor/999', comChave('chave-tv')), c.opcoes)).status, 404)
  assert.equal((await apiDublagem(pedido('/api/v1/voice_actor/999'), c.opcoes)).status, 401)
})

// ---- /api/v1/search/voice_actor?query= ----
const arquivoDaBusca = JSON.stringify({ versao: 1, em: 1, pessoas: [['1996790', 'Mauro Ramos', 'mauro ramos', 1837, 0], ['mw-maura-lima', 'Maura Lima', 'maura lima', 3, 0]] })
function cenarioBusca(status = 200) {
  const pedidos = []
  const buscar = async (url) => { pedidos.push(url); return new Response(status === 200 ? arquivoDaBusca : 'not found', { status }) }
  return { pedidos, opcoes: { buscar, cache: null, esperar: (p) => p, env, memoria: {} } }
}

test('search/voice_actor: formato do TMDB, lê o arquivo da publicação uma vez por hora', async () => {
  const c = cenarioBusca()
  const r = await apiDublagem(pedido('/api/v1/search/voice_actor?query=mau', comChave('chave-tv')), c.opcoes)
  assert.equal(r.status, 200)
  const corpo = await r.json()
  assert.deepEqual([corpo.page, corpo.total_results, corpo.results.map((p) => p.name)], [1, 2, ['Mauro Ramos', 'Maura Lima']])
  assert.equal(c.pedidos[0], `${BASE}/dados/busca-dubladores.json`)
  await apiDublagem(pedido('/api/v1/search/voice_actor?query=maura', comChave('chave-tv')), c.opcoes)
  assert.equal(c.pedidos.length, 1, 'a segunda busca usa a lista já lida')
})

test('search/voice_actor: consulta curta 400; sem o arquivo 503; sem chave 401', async () => {
  assert.equal((await apiDublagem(pedido('/api/v1/search/voice_actor?query=m', comChave('chave-tv')), cenarioBusca().opcoes)).status, 400)
  assert.equal((await apiDublagem(pedido('/api/v1/search/voice_actor', comChave('chave-tv')), cenarioBusca().opcoes)).status, 400)
  const semArquivo = await apiDublagem(pedido('/api/v1/search/voice_actor?query=mauro', comChave('chave-tv')), cenarioBusca(404).opcoes)
  assert.equal(semArquivo.status, 503)
  assert.equal((await semArquivo.json()).error, 'search_unavailable')
  assert.equal((await apiDublagem(pedido('/api/v1/search/voice_actor?query=mauro'), cenarioBusca().opcoes)).status, 401)
})
