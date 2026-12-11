import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { serie } = require('../functions/consumoFirestore.js')

/* o Monitoring de mentira: devolve as janelas alinhadas pelo FIM do pedido, inclusive a que termina no início (como o de verdade) */
function monitoring(valores) {
  return async (url) => {
    const q = new URL(url).searchParams
    const fim = Date.parse(q.get('interval.endTime'))
    const periodo = Number(q.get('aggregation.alignmentPeriod').replace('s', '')) * 1000
    const points = valores.map((n, i) => ({ interval: { endTime: new Date(fim - i * periodo).toISOString() }, value: { int64Value: String(n) } }))
    return { ok: true, json: async () => ({ timeSeries: [{ points }] }) }
  }
}

test('Monitoring: a janela que termina no início do pedido (um pedaço de antes) não entra na soma', async (t) => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  const horaCheia = Date.UTC(2026, 11, 11, 19)
  const agora = horaCheia + 342_000
  // a do pedaço da hora atual (1) e a anterior, do mesmo tamanho, terminando na hora cheia (5000: a hora anterior de novo)
  globalThis.fetch = monitoring([1, 5000])
  const pontos = await serie({ projeto: 'p', token: 't', metrica: 'm', inicio: horaCheia, fim: agora, periodo: 342 })
  assert.deepEqual(pontos.map(([, n]) => n), [1])
})

test('Monitoring: as horas fechadas do dia entram todas (só a que termina na meia-noite fica de fora)', async (t) => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  const meiaNoite = Date.UTC(2026, 11, 11, 8)
  globalThis.fetch = monitoring([10, 20, 30, 999]) // 3 horas do dia + a que termina na meia-noite
  const pontos = await serie({ projeto: 'p', token: 't', metrica: 'm', inicio: meiaNoite, fim: meiaNoite + 3 * 3600_000, periodo: 3600 })
  assert.deepEqual(pontos.map(([, n]) => n), [10, 20, 30])
})
