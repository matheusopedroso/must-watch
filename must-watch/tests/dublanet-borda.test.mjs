/*
 * O DubLanet cai e fica lento: a borda guarda cada tópico 30 dias (cloudflare/borda.js → fichasDoDublanet)
 * e a função lê dela primeiro (functions/dublanet.js → lerTopico / lerFicha).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fichasDoDublanet, VALIDADE_DUBLANET, VALIDADE_GUARDA } from '../cloudflare/borda.js'

const require = createRequire(import.meta.url)
const { lerTopico, lerFicha, DublanetFora } = require('../functions/dublanet.js')
const HTML = readFileSync(new URL('./fixtures/dublanet-vidas-passadas.html', import.meta.url), 'utf8')

function cacheDeMentira() {
  const guardado = new Map()
  return {
    guardado,
    match: async (req) => { const r = guardado.get(req.url); return r ? r.clone() : undefined },
    put: async (req, res) => { guardado.set(req.url, res) },
    delete: async (req) => guardado.delete(req.url),
  }
}
const pedido = (caminho) => new Request(`https://mustwatch.com.br${caminho}`)

test('borda: lê o tópico, guarda 30 dias e responde da cópia depois (sem pedir ao fórum)', async () => {
  const cache = cacheDeMentira()
  const pedidos = []
  const buscar = async (url) => { pedidos.push(url); return new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } }) }
  const r1 = await fichasDoDublanet(pedido('/dados/dublanet/12345'), { buscar, cache, esperar: (p) => p })
  assert.equal(r1.status, 200)
  assert.equal(r1.headers.get('x-borda'), '1')
  assert.equal(r1.headers.get('cache-control'), `public, max-age=${VALIDADE_DUBLANET}`)
  assert.deepEqual(pedidos, ['https://www.dublanet.com.br/comunidade/archive/index.php?thread-12345.html'])
  await new Promise((r) => setTimeout(r, 0))
  const r2 = await fichasDoDublanet(pedido('/dados/dublanet/12345'), { buscar, cache })
  assert.equal(r2.headers.get('x-da-copia'), '1')
  assert.equal(await r2.text(), HTML)
  assert.equal(pedidos.length, 1)
  // esquecer: apaga a cópia
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/12345?esquecer=1'), { buscar, cache })).status, 204)
  assert.equal(cache.guardado.size, 0)
})

test('borda: o fórum lento ou com erro não é guardado; só id numérico', async () => {
  const cache = cacheDeMentira()
  // o tempo esgotado (AbortSignal.timeout) chega como erro na busca
  const lento = await fichasDoDublanet(pedido('/dados/dublanet/1'), { cache, buscar: async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }) } })
  assert.equal(lento.status, 504)
  assert.equal(lento.headers.get('x-borda'), '1')
  const erro = await fichasDoDublanet(pedido('/dados/dublanet/1'), { cache, buscar: async () => new Response('x', { status: 503 }) })
  assert.equal(erro.status, 502)
  assert.equal(erro.headers.get('x-status-dublanet'), '503')
  assert.equal(cache.guardado.size, 0)
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/abc'), { cache })).status, 404)
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/1/../x'), { cache })).status, 404)
})

const resposta = (corpo, status = 200, cab = {}) => new Response(corpo, { status, headers: cab })

test('função: lê pela borda; a borda diz que o fórum caiu → não insiste direto', async () => {
  const pedidos = []
  const ok = await lerTopico(7, { buscar: async (u) => { pedidos.push(u); return resposta(HTML, 200, { 'x-borda': '1', 'x-da-copia': '1' }) } })
  assert.equal(ok.daCopia, true)
  assert.deepEqual(pedidos, ['https://mustwatch.com.br/dados/dublanet/7'])
  const fora = []
  await assert.rejects(lerTopico(7, { buscar: async (u) => { fora.push(u); return resposta(null, 504, { 'x-borda': '1' }) } }), (e) => e instanceof DublanetFora && /demorou demais/.test(e.message))
  assert.equal(fora.length, 1)
  // erro do fórum para a borda: tenta direto uma vez (o fórum pode barrar só o Cloudflare)
  const dois = []
  const direto = await lerTopico(7, { buscar: async (u) => { dois.push(u); return u.startsWith('https://mustwatch') ? resposta(null, 502, { 'x-borda': '1', 'x-status-dublanet': '403' }) : resposta(HTML) } })
  assert.equal(direto.daCopia, false)
  assert.equal(dois.length, 2)
  await assert.rejects(lerTopico(7, { buscar: async (u) => (u.startsWith('https://mustwatch') ? resposta(null, 502, { 'x-borda': '1' }) : resposta('x', 503)) }), /respondeu 503/)
})

test('função: a borda fora (sem o carimbo) → lê direto do DubLanet, como antes', async () => {
  const pedidos = []
  const r = await lerTopico(7, {
    buscar: async (u) => {
      pedidos.push(u)
      if (u.startsWith('https://mustwatch.com.br')) throw new Error('borda fora')
      return resposta(HTML)
    },
  })
  assert.equal(r.daCopia, false)
  assert.deepEqual(pedidos, ['https://mustwatch.com.br/dados/dublanet/7', 'https://www.dublanet.com.br/comunidade/archive/index.php?thread-7.html'])
})

test('função: cópia guardada sem ficha (página de erro do fórum) é esquecida e lida de novo', async () => {
  const pedidos = []
  let primeira = true
  const ficha = await lerFicha(7, {
    buscar: async (u) => {
      pedidos.push(u)
      if (u.endsWith('esquecer=1')) return resposta(null, 204, { 'x-borda': '1' })
      if (primeira) { primeira = false; return resposta('<html>manutenção</html>', 200, { 'x-borda': '1', 'x-da-copia': '1' }) }
      return resposta(HTML, 200, { 'x-borda': '1' })
    },
  })
  assert.ok(ficha?.ficha)
  assert.deepEqual(pedidos, ['https://mustwatch.com.br/dados/dublanet/7', 'https://mustwatch.com.br/dados/dublanet/7?esquecer=1', 'https://mustwatch.com.br/dados/dublanet/7'])
})

// ---- a guarda única (Workers KV): o tópico lido num data center vale para todos ----
function guardaDeMentira({ falhar = false } = {}) {
  const valores = new Map()
  const ops = []
  return {
    valores, ops,
    get: async (k, o) => { ops.push(['get', k, o?.type]); if (falhar) throw new Error('limite do dia'); return valores.get(k) ?? null },
    put: async (k, v, o) => { ops.push(['put', k, o?.expirationTtl]); if (falhar) throw new Error('limite do dia'); valores.set(k, v) },
    delete: async (k) => { ops.push(['delete', k]); if (falhar) throw new Error('limite do dia'); valores.delete(k) },
  }
}

test('guarda única: o tópico lido do fórum vai para o KV (gzip, 90 dias) e outro data center lê de lá sem ir ao fórum', async () => {
  const guarda = guardaDeMentira()
  const pedidos = []
  const buscar = async (url) => { pedidos.push(url); return new Response(HTML, { status: 200 }) }
  const esperas = []
  const r1 = await fichasDoDublanet(pedido('/dados/dublanet/777'), { buscar, cache: cacheDeMentira(), guarda, esperar: (p) => esperas.push(p) })
  await Promise.all(esperas)
  assert.equal(await r1.text(), HTML)
  assert.deepEqual(guarda.ops.find((o) => o[0] === 'put'), ['put', 't777', VALIDADE_GUARDA])
  const gz = new Uint8Array(guarda.valores.get('t777'))
  assert.deepEqual([gz[0], gz[1]], [0x1f, 0x8b]) // gzip
  assert.ok(gz.length < HTML.length)

  // outro data center (cache vazio): vem da guarda, sem pedir ao fórum, e passa a ter a cópia local
  const outroCache = cacheDeMentira()
  const r2 = await fichasDoDublanet(pedido('/dados/dublanet/777'), { buscar, cache: outroCache, guarda, esperar: (p) => p })
  assert.equal(pedidos.length, 1)
  assert.equal(r2.headers.get('X-Da-Guarda'), '1')
  assert.equal(r2.headers.get('X-Da-Copia'), '1')
  assert.equal(await r2.text(), HTML)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(outroCache.guardado.size, 1)
  // soCopia também acha na guarda
  const r3 = await fichasDoDublanet(pedido('/dados/dublanet/777?soCopia=1'), { buscar, cache: cacheDeMentira(), guarda })
  assert.equal(r3.status, 200)
  // esquecer apaga do cache e da guarda
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/777?esquecer=1'), { buscar, cache: outroCache, guarda })).status, 204)
  assert.equal(guarda.valores.has('t777'), false)
})

test('guarda única: o KV no limite do dia (falha) não derruba nada — segue como antes', async () => {
  const guarda = guardaDeMentira({ falhar: true })
  const buscar = async () => new Response(HTML, { status: 200 })
  const esperas = []
  const r = await fichasDoDublanet(pedido('/dados/dublanet/778'), { buscar, cache: cacheDeMentira(), guarda, esperar: (p) => esperas.push(p) })
  await Promise.all(esperas)
  assert.equal(r.status, 200)
  assert.equal(await r.text(), HTML)
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/778?esquecer=1'), { buscar, cache: cacheDeMentira(), guarda })).status, 204)
  // sem guarda nenhuma: como antes
  assert.equal((await fichasDoDublanet(pedido('/dados/dublanet/779'), { buscar, cache: cacheDeMentira() })).status, 200)
})
