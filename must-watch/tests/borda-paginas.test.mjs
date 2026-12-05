/*
 * As listas da borda em páginas (05/12/2026): a REST do Firestore corta a resposta por tamanho — a Delart (~11 MB)
 * vinha em 2 páginas e a borda só servia a primeira (4 das 7 partes). Agora a borda aceita ?pagina=<token> e
 * quem lê (app e servidor) segue até o fim; uma página que falhar = vai ao banco (nunca meia lista).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { documentosPublicos } from '../cloudflare/borda.js'
import { comPagina } from '@/utils/dadosPublicos'

const require = createRequire(import.meta.url)
const { criarLeitor } = require('../functions/bordaServidor.js')

const parte = (n) => ({ fields: { n: { integerValue: String(n) } } })
// a REST de mentira: 2 páginas
function rest(pedidos) {
  return async (endereco) => {
    pedidos.push(endereco)
    const segunda = endereco.includes('pageToken=TOK%2B1')
    return new Response(JSON.stringify(segunda ? { documents: [parte(4), parte(5), parte(6)] } : { documents: [parte(0), parte(1), parte(2), parte(3)], nextPageToken: 'TOK+1' }), { status: 200 })
  }
}

test('borda: ?pagina vai como pageToken para a REST, e cada página é guardada à parte', async () => {
  const pedidos = []
  const guardadas = new Map()
  const cache = { match: async (r) => guardadas.get(r.url), put: async (r, resp) => { guardadas.set(r.url, resp) } }
  const esperar = (p) => p
  const r1 = await documentosPublicos(new Request('https://mustwatch.com.br/dados/estudio/delart'), { buscar: rest(pedidos), cache, esperar })
  const c1 = await r1.json()
  assert.equal(c1.documents.length, 4)
  assert.equal(c1.nextPageToken, 'TOK+1')
  const r2 = await documentosPublicos(new Request(`https://mustwatch.com.br${comPagina('/dados/estudio/delart', 'TOK+1')}`), { buscar: rest(pedidos), cache, esperar })
  assert.equal((await r2.json()).documents.length, 3)
  assert.match(pedidos[1], /&pageToken=TOK%2B1$/)
  assert.equal(guardadas.size, 2)
  // da cópia: nenhum pedido a mais
  await documentosPublicos(new Request(`https://mustwatch.com.br${comPagina('/dados/estudio/delart', 'TOK+1')}`), { buscar: rest(pedidos), cache, esperar })
  assert.equal(pedidos.length, 2)
})

test('borda: página inválida ou em documento único é recusada', async () => {
  const buscar = async () => { throw new Error('não devia buscar') }
  assert.equal((await documentosPublicos(new Request('https://mustwatch.com.br/dados/estudio/delart?pagina=a%20b'), { buscar, cache: null })).status, 400)
  assert.equal((await documentosPublicos(new Request('https://mustwatch.com.br/dados/doc/dublagens/filme:1?pagina=abc'), { buscar, cache: null })).status, 400)
})

// a borda vista de fora: responde as 2 páginas com o carimbo
function bordaDeMentira({ falharSegunda = false } = {}) {
  const pedidos = []
  const buscar = async (caminho) => {
    pedidos.push(String(caminho))
    const segunda = String(caminho).includes('pagina=')
    if (segunda && falharSegunda) return new Response('x', { status: 502 })
    const corpo = segunda ? { documents: [parte(4), parte(5), parte(6)] } : { documents: [parte(0), parte(1), parte(2), parte(3)], nextPageToken: 'TOK+1' }
    return new Response(JSON.stringify(corpo), { status: 200, headers: { 'x-borda': '1' } })
  }
  return { pedidos, buscar }
}

test('app: as partes do estúdio seguem as páginas; uma página falhando = null (lê do banco)', async () => {
  const { lerPartesDoEstudioPelaBorda } = await import('../src/services/borda.js')
  const ok = bordaDeMentira()
  const partes = await lerPartesDoEstudioPelaBorda('delart', { buscar: ok.buscar, ativa: () => true })
  assert.deepEqual(partes.map((p) => p.n), [0, 1, 2, 3, 4, 5, 6])
  assert.equal(ok.pedidos[1], '/dados/estudio/delart?pagina=TOK%2B1')
  const ruim = bordaDeMentira({ falharSegunda: true })
  assert.equal(await lerPartesDoEstudioPelaBorda('delart', { buscar: ruim.buscar, ativa: () => true }), null)
})

test('servidor (prévia): as partes do estúdio seguem as páginas; uma falhando vai ao banco', async () => {
  const ok = bordaDeMentira()
  const leitor = criarLeitor(null, { buscar: (c, o) => ok.buscar(new URL(c).pathname + new URL(c).search, o) })
  assert.deepEqual((await leitor.partesDoEstudio('delart')).map((p) => p.n), [0, 1, 2, 3, 4, 5, 6])
  let banco = 0
  const db = { collection: () => ({ doc: () => ({ collection: () => ({ get: async () => { banco++; return { docs: [{ data: () => ({ n: 9 }) }] } } }) }) }) }
  const ruim = bordaDeMentira({ falharSegunda: true })
  const leitor2 = criarLeitor(db, { buscar: (c, o) => ruim.buscar(new URL(c).pathname + new URL(c).search, o) })
  assert.deepEqual(await leitor2.partesDoEstudio('delart'), [{ n: 9 }])
  assert.equal(banco, 1)
})
