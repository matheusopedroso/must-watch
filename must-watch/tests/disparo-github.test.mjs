// A vigia dispara o lote e (às 04h de Brasília) a publicação pela API do GitHub (functions/disparoGithub.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { oQueDisparar, dispararWorkflows, avisarSeRecusado, mensagemDoDisparo } = require('../functions/disparoGithub.js')

const as = (horaUtc) => Date.UTC(2026, 11, 15, horaUtc, 17) // Brasília = UTC-3

test('toda hora o lote; às 04h de Brasília, também a publicação (como a agendada: madrugada=true)', () => {
  assert.deepEqual(oQueDisparar(as(12)).map((d) => d.workflow), ['lote-dublanet-automatico.yml'])
  const madrugada = oQueDisparar(as(7)) // 04:17 em Brasília
  assert.deepEqual(madrugada.map((d) => d.workflow), ['lote-dublanet-automatico.yml', 'ci.yml'])
  assert.deepEqual(madrugada[1].inputs, { madrugada: 'true' })
})

test('o disparo: POST na main com o token; 204 = ok, qualquer outra resposta = recusado', async () => {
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

test('o vencimento do token: lido da resposta do GitHub; avisa a partir de 14 dias antes', async () => {
  const cabecalhos = { get: (n) => (n === 'github-authentication-token-expiration' ? '2026-12-25 15:12:00 -0300' : null) }
  const [r] = await dispararWorkflows({ token: 'tk', agora: as(12), buscar: async () => ({ status: 204, headers: cabecalhos }) })
  assert.equal(r.expira, Date.parse('2026-12-25T15:12:00-03:00'))
  assert.match(mensagemDoDisparo([r], as(12)), /vence em 11 dias/)
  assert.equal(mensagemDoDisparo([{ ...r, expira: as(12) + 30 * 86_400_000 }], as(12)), null)
  // o workflow quebrado (422) também avisa, sem mandar trocar o token
  assert.match(mensagemDoDisparo([{ workflow: 'ci.yml', recusado: true, status: 422 }]), /respondeu 422 para ci\.yml.*Confira o workflow/)
  assert.match(mensagemDoDisparo([{ workflow: 'x', recusado: true, status: 401 }]), /venceu ou foi apagado.*DISPARO_GITHUB/)
})

test('a agenda: índice do DubLanet na segunda 02h, fotos da wiki dom/ter/qui 06h, a fila na terça 07h (com os campos da agendada)', async () => {
  const { readFileSync } = await import('node:fs')
  const { AGENDA } = require('../functions/disparoGithub.js')
  const em = (dia, hora) => Date.UTC(2026, 11, dia, hora + 3, 17) // dia de dez/2026, hora de Brasília
  const nomes = (t) => oQueDisparar(t).map((d) => d.workflow)
  // 14/12/2026 é segunda; 15 terça; 13 domingo
  assert.deepEqual(nomes(em(14, 2)), ['lote-dublanet-automatico.yml', 'dublanet.yml'])
  assert.deepEqual(oQueDisparar(em(14, 2))[1].inputs, { completo: 'false' })
  assert.deepEqual(nomes(em(15, 6)), ['lote-dublanet-automatico.yml', 'fotos-wiki.yml'])
  assert.deepEqual(oQueDisparar(em(15, 6))[1].inputs, { tudo: 'false' })
  assert.deepEqual(nomes(em(15, 7)), ['lote-dublanet-automatico.yml', 'simular-lote-dublanet.yml'])
  assert.deepEqual(nomes(em(13, 6)), ['lote-dublanet-automatico.yml', 'fotos-wiki.yml'])
  assert.deepEqual(nomes(em(16, 6)), ['lote-dublanet-automatico.yml']) // quarta: nada além do lote
  // todo workflow da agenda aceita ser disparado e tem os campos que a vigia manda
  for (const { workflow, inputs } of AGENDA) {
    const fluxo = readFileSync(new URL(`../../.github/workflows/${workflow}`, import.meta.url), 'utf8')
    assert.match(fluxo, /workflow_dispatch:/, workflow)
    for (const campo of Object.keys(inputs)) assert.match(fluxo, new RegExp(`\\n {6}${campo}:`), `${workflow}: ${campo}`)
  }
})
