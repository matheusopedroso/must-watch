import { test } from 'node:test'
import assert from 'node:assert/strict'
import borda, { tunelDoSentry, ponteDeImagens, enderecoDaOrigem } from '../cloudflare/borda.js'

const envelope = (dsn) => new TextEncoder().encode(`${JSON.stringify({ dsn })}\n{"type":"event"}\n{}`)

test('túnel do Sentry na borda: repassa só o envelope do nosso projeto', async () => {
  const enviados = []
  const buscar = async (url) => { enviados.push(url); return new Response(null, { status: 200 }) }
  const ok = await tunelDoSentry(new Request('https://mustwatch.com.br/erros', { method: 'POST', body: envelope('https://abc@o123.ingest.us.sentry.io/456') }), { buscar })
  assert.equal(ok.status, 200)
  assert.deepEqual(enviados, ['https://o123.ingest.us.sentry.io/api/456/envelope/'])
  const alheio = await tunelDoSentry(new Request('https://mustwatch.com.br/erros', { method: 'POST', body: envelope('https://abc@evil.example.com/1') }), { buscar })
  assert.equal(alheio.status, 400)
  assert.equal((await tunelDoSentry(new Request('https://mustwatch.com.br/erros'), { buscar })).status, 405)
  assert.equal(enviados.length, 1)
})

test('ponte de imagens na borda: só as origens conhecidas, com cache longo e sem guardar erro', async () => {
  const pedidos = []
  const buscar = async (url, init) => {
    pedidos.push({ url, referer: init?.headers?.referer })
    if (url.includes('falta')) return new Response('', { status: 404 })
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } })
  }
  const guardadas = new Map()
  const cache = { match: async (r) => guardadas.get(r.url), put: async (r, resp) => { guardadas.set(r.url, resp) } }
  const tarefas = []
  const opcoes = { buscar, cache, esperar: (p) => tarefas.push(p) }

  const tmdb = await ponteDeImagens(new Request('https://mustwatch.com.br/img/t/p/w500/abcdefgh123.jpg'), opcoes)
  assert.equal(tmdb.status, 200)
  assert.match(tmdb.headers.get('cache-control'), /immutable/)
  assert.equal(tmdb.headers.get('access-control-allow-origin'), '*')
  assert.equal(pedidos[0].url, 'https://image.tmdb.org/t/p/w500/abcdefgh123.jpg')
  await Promise.all(tarefas)
  // a segunda vez vem do cache: ninguém lá fora é chamado
  await ponteDeImagens(new Request('https://mustwatch.com.br/img/t/p/w500/abcdefgh123.jpg'), opcoes)
  assert.equal(pedidos.length, 1)

  // a wiki leva o Referer dela
  await ponteDeImagens(new Request('https://mustwatch.com.br/img/wiki/dublagem/images/a/ab/Foto.jpg'), opcoes)
  assert.equal(pedidos[1].referer, 'https://dublagem.fandom.com/')

  // caminho fora das regras: 400 sem chamar ninguém; 404 de lá: 404 sem guardar
  assert.equal((await ponteDeImagens(new Request('https://mustwatch.com.br/img/../etc/passwd'), opcoes)).status, 400)
  assert.equal((await ponteDeImagens(new Request('https://mustwatch.com.br/img/t/p/w500/faltaesta123.jpg'), opcoes)).status, 404)
  assert.equal([...guardadas.keys()].some((k) => k.includes('falta')), false)
})

test('o Storage pela URL pública (sem token) e o roteamento do Worker', async () => {
  assert.equal(enderecoDaOrigem({ tipo: 'fs', objeto: 'pessoas/123.webp' }),
    'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/pessoas%2F123.webp?alt=media')
  const ctx = { waitUntil: () => {} }
  const r = await borda.fetch(new Request('https://mustwatch.com.br/erros'), {}, ctx)
  assert.equal(r.status, 405)
})

test('borda: as partes do índice de um dublador dividido (/dados/partes/dubladores/{id})', async () => {
  const { documentosPublicos } = await import('../cloudflare/borda.js')
  const pedidos = []
  const buscar = async (url) => { pedidos.push(url); return new Response('{"documents":[]}', { status: 200 }) }
  const r = await documentosPublicos(new Request('https://mustwatch.com.br/dados/partes/dubladores/1996790'), { buscar, cache: null })
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('x-borda'), '1')
  assert.match(pedidos[0], /documents\/dubladores\/1996790\/partes\?pageSize=60&key=/)
  assert.equal((await documentosPublicos(new Request('https://mustwatch.com.br/dados/partes/estudios/delart'), { buscar, cache: null })).status, 404)
})
