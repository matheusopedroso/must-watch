/*
 * O DubLanet devagar e o vigia (dez/2026): a hospedagem bane por horas quem pede demais.
 *   - app: entre dois pedidos que vão ao fórum, pelo menos 5 s; a cópia da borda não espera;
 *   - borda: ?soCopia=1 responde só a cópia (sem cópia, 404 sem pedir ao fórum);
 *   - vigia (functions/vigiaDublanet.js): fora → anota e para; no ar → guarda as fichas da fila, devagar,
 *     para no primeiro que falhar, e avisa.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fichasDoDublanet } from '../cloudflare/borda.js'
import { buscarFichaDublanetFirebase, _reiniciarRitmo, INTERVALO_DUBLANET } from '@/services/firebase/dublanet'

const require = createRequire(import.meta.url)
const { rodarVigia, PAUSA } = require('../functions/vigiaDublanet.js')
const { lerTopico, DublanetFora } = require('../functions/dublanet.js')

test('app: 5 s entre pedidos que vão ao fórum; a cópia não espera nem conta', async () => {
  _reiniciarRitmo()
  let agora = 100_000
  const esperas = []
  const respostas = [{ daCopia: false }, { daCopia: true }, { daCopia: false }, { daCopia: false }]
  const chamadas = []
  const deps = {
    agora: () => agora,
    esperar: async (ms) => { esperas.push(ms); agora += ms },
    chamar: async (_nome, dados) => { chamadas.push(dados); return respostas.shift() },
  }
  await buscarFichaDublanetFirebase(1, deps) // ao fórum
  agora += 1000
  await buscarFichaDublanetFirebase(2, deps) // espera 4 s (veio da cópia)
  await buscarFichaDublanetFirebase(3, deps) // a cópia não conta: espera de novo até 5 s depois do 1º
  await buscarFichaDublanetFirebase(4, deps) // 5 s depois do 3º
  assert.deepEqual(esperas, [4000, INTERVALO_DUBLANET])
  // só cópia: direto, sem fila
  await buscarFichaDublanetFirebase(9, { ...deps, chamar: async (_n, d) => { chamadas.push(d); return {} } , soCopia: true })
  assert.deepEqual(chamadas.at(-1), { tid: 9, soCopia: true })
  _reiniciarRitmo()
})

test('borda: ?soCopia=1 não pede ao fórum', async () => {
  const guardado = new Map()
  const cache = { match: async (r) => guardado.get(r.url)?.clone(), put: async (r, x) => { guardado.set(r.url, x) }, delete: async () => true }
  const buscar = async () => { throw new Error('não devia ir ao fórum') }
  const r = await fichasDoDublanet(new Request('https://mustwatch.com.br/dados/dublanet/5?soCopia=1'), { buscar, cache })
  assert.equal(r.status, 404)
  assert.equal(r.headers.get('x-sem-copia'), '1')
  guardado.set('https://mustwatch.com.br/dados/dublanet/5', new Response('<html>ficha</html>', { status: 200 }))
  const r2 = await fichasDoDublanet(new Request('https://mustwatch.com.br/dados/dublanet/5?soCopia=1'), { buscar, cache })
  assert.equal(r2.status, 200)
  assert.equal(r2.headers.get('x-da-copia'), '1')
})

test('servidor: soCopia usa a borda só com a cópia; sem cópia, DublanetFora', async () => {
  const pedidos = []
  const com = await lerTopico(5, { soCopia: true, buscar: async (u) => { pedidos.push(u); return new Response('x', { status: 200, headers: { 'x-borda': '1', 'x-da-copia': '1' } }) } })
  assert.equal(com.daCopia, true)
  assert.match(pedidos[0], /\/dados\/dublanet\/5\?soCopia=1$/)
  await assert.rejects(lerTopico(5, { soCopia: true, buscar: async () => new Response(null, { status: 404, headers: { 'x-borda': '1' } }) }), (e) => e instanceof DublanetFora)
})

/* ---------- o vigia ---------- */
function banco({ estado = {}, fila = [] } = {}) {
  const gravados = []
  const docs = new Map([
    ['indices/vigiaDublanet', estado],
    ['indices/dublanet', { partes: 1 }],
    ['indices/dublanet-0', { entradas: [] }],
  ])
  const db = {
    gravados,
    doc: (c) => ({
      get: async () => ({ data: () => docs.get(c) }),
      set: async (v, o) => { gravados.push([c, v, o]); docs.set(c, { ...(docs.get(c) || {}), ...v }) },
    }),
    collection: () => ({ where: () => ({ limit: () => ({ get: async () => ({ empty: !fila.length, size: fila.length, docs: fila.map((id) => ({ id })) }) }) }) }),
  }
  return db
}

test('vigia: fora → anota uma vez e para (sem ler a fila)', async () => {
  const db = banco({ estado: { noAr: true } })
  const r = await rodarVigia(db, { buscar: async () => new Response(null, { status: 503 }), agora: 10 })
  assert.deepEqual(r, { noAr: false })
  assert.deepEqual(db.gravados, [['indices/vigiaDublanet', { noAr: false, foraDesde: 10, verificadoEm: 10 }, { merge: true }]])
  const de_novo = banco({ estado: { noAr: false } })
  await rodarVigia(de_novo, { buscar: async () => { throw new Error('timeout') } })
  assert.deepEqual(de_novo.gravados, []) // já estava fora: nem grava
})

test('vigia: no ar e a fila vazia → anota, sem aviso; logo depois, pula (6 h)', async () => {
  const avisos = []
  const db = banco({ estado: { noAr: false } })
  const r = await rodarVigia(db, { buscar: async () => new Response('ok'), avisar: async (m) => avisos.push(m), agora: 1000 })
  assert.equal(r.obras, 0)
  assert.equal(avisos.length, 0)
  const r2 = await rodarVigia(db, { buscar: async () => new Response('ok'), agora: 2000 })
  assert.equal(r2.pulou, true)
})

test('vigia: voltou com fila → guarda as fichas devagar, para quando cair, e avisa', async () => {
  const { topicosDoTitulo } = require('../functions/gerado/dublagem.cjs')
  assert.equal(typeof topicosDoTitulo, 'function')
  const db = banco({ estado: { noAr: false }, fila: ['filme:1', 'filme:2'] })
  // o índice do DubLanet com um tópico para cada filme
  const entradas = [[101, 'Filme Um', 32], [102, 'Filme Dois', 32]]
  await db.doc('indices/dublanet-0').set({ dados: JSON.stringify(entradas) })
  const pausas = []
  const avisos = []
  const buscar = async (u) => {
    if (u.includes('api.themoviedb.org')) {
      const id = /movie\/(\d+)/.exec(u)[1]
      return new Response(JSON.stringify({ title: id === '1' ? 'Filme Um' : 'Filme Dois', original_title: '', release_date: '', genres: [] }))
    }
    if (u.includes('/dados/dublanet/101')) return new Response('x', { status: 200, headers: { 'x-borda': '1' } })
    if (u.includes('/dados/dublanet/102')) return new Response(null, { status: 504, headers: { 'x-borda': '1' } })
    return new Response('ok')
  }
  const r = await rodarVigia(db, { buscar, chaveTmdb: 'k', avisar: async (m) => avisos.push(m), dormir: async (ms) => pausas.push(ms), agora: 5 })
  assert.equal(r.obras, 2)
  assert.equal(r.avisou, true)
  assert.match(avisos[0].corpo, /2 obras esperando o DubLanet/)
  assert.equal(r.guardadas, 1) // o 101 foi ao fórum e ficou guardado
  assert.deepEqual(pausas, [PAUSA]) // devagar: pausa depois do que foi ao fórum
  assert.equal(r.parou, true) // o 102 deu 504: parou ali
  const estado = db.gravados.at(-1)[1]
  assert.equal(estado.noAr, true)
  assert.equal(estado.avisadoEm, 5)
})
