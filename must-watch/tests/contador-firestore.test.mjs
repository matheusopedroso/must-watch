/* A contagem de leituras e gravações do dia (services/contadorFirestore.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'

const guardado = new Map()
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)) }
const { envolverComContagem, usoDoDia } = await import('@/services/contadorFirestore')

function loteFalso() {
  return { set() {}, update() {}, delete() {}, commit: async () => {} }
}
const fs = {
  getDoc: async () => ({}),
  getDocs: async () => ({ size: 7 }),
  getCount: async () => ({ data: () => ({ count: 2500 }) }),
  setDoc: async () => {}, updateDoc: async () => {}, deleteDoc: async () => {}, addDoc: async () => {},
  writeBatch: () => loteFalso(),
  runTransaction: async (_db, fn) => fn({ get: async () => ({}), set() {}, update() {}, delete() {} }),
  doc: () => 'doc',
}

test('conta leituras e gravações como a cobrança do Firestore', async () => {
  const c = envolverComContagem(fs)
  const antes = { ...usoDoDia.value }
  await c.getDoc()
  await c.getDocs()
  await c.getCount()
  await c.setDoc(); await c.updateDoc(); await c.deleteDoc()
  const lote = c.writeBatch()
  lote.set().update().delete()
  await lote.commit()
  await c.runTransaction(null, async (t) => { await t.get(); t.set(); t.update() })
  assert.equal(usoDoDia.value.leituras - antes.leituras, 1 + 7 + 3 + 1)
  assert.equal(usoDoDia.value.gravacoes - antes.gravacoes, 3 + 3 + 2)
  assert.equal(c.doc(), 'doc') // o resto passa direto
  assert.equal(JSON.parse(guardado.get('mustwatch:firestore-do-dia')).leituras, usoDoDia.value.leituras)
})

test('consulta vazia custa 1 leitura; erro não conta', async () => {
  const c = envolverComContagem({ ...fs, getDocs: async () => ({ size: 0 }), getDoc: async () => { throw new Error('x') } })
  const antes = usoDoDia.value.leituras
  await c.getDocs()
  await assert.rejects(c.getDoc())
  assert.equal(usoDoDia.value.leituras - antes, 1)
})
