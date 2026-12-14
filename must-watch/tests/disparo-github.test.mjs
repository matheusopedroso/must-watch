// A vigia dispara o lote e (às 04h de Brasília) a publicação pela API do GitHub (functions/disparoGithub.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { oQueDisparar, dispararWorkflows, avisarSeRecusado } = require('../functions/disparoGithub.js')

const as = (horaUtc) => Date.UTC(2026, 11, 15, horaUtc, 17) // Brasília = UTC-3

test('toda hora o lote; às 04h de Brasília, também a publicação (como a agendada: madrugada=true)', () => {
  assert.deepEqual(oQueDisparar(as(12)).map((d) => d.workflow), ['lote-dublanet-automatico.yml'])
  const madrugada = oQueDisparar(as(7)) // 04:17 em Brasília
  assert.deepEqual(madrugada.map((d) => d.workflow), ['lote-dublanet-automatico.yml', 'ci.yml'])
  assert.deepEqual(madrugada[1].inputs, { madrugada: 'true' })
})

test('o disparo: POST na main com o token; 204 = ok, 401/403/404 = recusado', async () => {
  const pedidos = []
  const buscar = async (url, op) => { pedidos.push([url, op]); return { status: 204 } }
  const r = await dispararWorkflows({ token: 'tk', agora: as(7), buscar })
  assert.deepEqual(r.map((d) => [d.workflow, d.ok]), [['lote-dublanet-automatico.yml', true], ['ci.yml', true]])
  assert.match(pedidos[0][0], /repos\/matheusopedroso\/must-watch\/actions\/workflows\/lote-dublanet-automatico\.yml\/dispatches$/)
  assert.equal(pedidos[0][1].headers.Authorization, 'Bearer tk')
  assert.deepEqual(JSON.parse(pedidos[1][1].body), { ref: 'main', inputs: { madrugada: 'true' } })
  const recusado = await dispararWorkflows({ token: 'velho', agora: as(12), buscar: async () => ({ status: 401 }) })
  assert.equal(recusado[0].recusado, true)
  // a rede caiu: não é recusa (não avisa)
  assert.equal((await dispararWorkflows({ token: 'tk', agora: as(12), buscar: async () => { throw new Error('rede') } }))[0].recusado, false)
  assert.equal((await dispararWorkflows({ token: '' }))[0].recusado, true)
})

test('token recusado: avisa o admin uma vez por dia', async () => {
  const docs = {}
  const db = { doc: (p) => ({ get: async () => ({ data: () => docs[p] }), set: async (v) => { docs[p] = { ...(docs[p] || {}), ...v } } }) }
  const avisos = []
  const avisar = async (m) => avisos.push(m)
  const recusado = [{ workflow: 'x', recusado: true, status: 401 }]
  assert.equal(await avisarSeRecusado(db, recusado, avisar, as(12)), true)
  assert.equal(await avisarSeRecusado(db, recusado, avisar, as(13)), false) // mesmo dia
  assert.equal(avisos.length, 1)
  assert.match(avisos[0], /DISPARO_GITHUB/)
  assert.equal(await avisarSeRecusado(db, [{ ok: true, status: 204 }], avisar, as(14)), false)
  assert.equal(await avisarSeRecusado(db, recusado, avisar, as(12) + 86_400_000), true) // outro dia
})
