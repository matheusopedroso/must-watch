import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { envolverFirestore } from '../src/services/firebase/firestoreTeste.js'
import { limparCopias, economia } from '../src/services/modoTeste.js'

// Firestore falso: guarda documentos num Map e conta as leituras de verdade
function bancoFalso(inicial = {}) {
  const docs = new Map(Object.entries(inicial))
  const leituras = { n: 0 }
  const ref = (caminho) => ({ path: caminho, id: caminho.split('/').pop() })
  const snap = (caminho) => ({ id: caminho.split('/').pop(), ref: ref(caminho), exists: () => docs.has(caminho), data: () => (docs.has(caminho) ? structuredClone(docs.get(caminho)) : undefined) })
  const filhos = (colecao) => [...docs.keys()].filter((c) => c.split('/').slice(0, -1).join('/') === colecao)
  const real = {
    doc: (_db, caminho) => ref(caminho),
    collection: (_db, caminho) => ({ type: 'collection', path: caminho }),
    async getDoc(r) { leituras.n += 1; return snap(r.path) },
    async getDocs(c) {
      const lista = filhos(c.path ?? c._query.path.canonicalString()).map(snap)
      leituras.n += Math.max(1, lista.length)
      return { docs: lista, size: lista.length, empty: !lista.length, forEach: (f) => lista.forEach(f) }
    },
    async setDoc(r, dados, op) { docs.set(r.path, op?.merge ? { ...(docs.get(r.path) || {}), ...dados } : dados) },
    async deleteDoc(r) { docs.delete(r.path) },
    async updateDoc(r, dados) { docs.set(r.path, { ...docs.get(r.path), ...dados }) },
    writeBatch() {
      const ops = []
      return { set: (r, d, o) => ops.push(() => real.setDoc(r, d, o)), update: (r, d) => ops.push(() => real.updateDoc(r, d)), delete: (r) => ops.push(() => real.deleteDoc(r)), commit: async () => { for (const f of ops) await f() } }
    },
  }
  return { real, leituras, docs }
}

beforeEach(async () => { await limparCopias(); economia.firestore = 0 })

test('documento é lido uma vez; depois vem da cópia (inclusive "não existe")', async () => {
  const { real, leituras } = bancoFalso({ 'dublagens/filme:1': { chave: 'filme:1' } })
  const fs = envolverFirestore(real, {})
  assert.equal((await fs.getDoc(fs.doc({}, 'dublagens/filme:1'))).data().chave, 'filme:1')
  assert.equal((await fs.getDoc(fs.doc({}, 'dublagens/filme:1'))).data().chave, 'filme:1')
  assert.equal((await fs.getDoc(fs.doc({}, 'dublagens/filme:2'))).exists(), false)
  assert.equal((await fs.getDoc(fs.doc({}, 'dublagens/filme:2'))).exists(), false)
  assert.equal(leituras.n, 2)
  assert.equal(economia.firestore, 2)
})

test('coleção: gravação e exclusão atualizam a cópia sem reler', async () => {
  const { real, leituras } = bancoFalso({ 'usuarios/u/historico/a': { chave: 'a', nota: 1 }, 'usuarios/u/historico/b': { chave: 'b' } })
  const fs = envolverFirestore(real, {})
  const col = fs.collection({}, 'usuarios/u/historico')
  assert.equal((await fs.getDocs(col)).size, 2)
  await fs.setDoc(fs.doc({}, 'usuarios/u/historico/c'), { chave: 'c' })
  await fs.setDoc(fs.doc({}, 'usuarios/u/historico/a'), { nota: 5 }, { merge: true })
  await fs.deleteDoc(fs.doc({}, 'usuarios/u/historico/b'))
  const depois = await fs.getDocs(col)
  assert.deepEqual(depois.docs.map((d) => d.id).sort(), ['a', 'c'])
  assert.deepEqual(depois.docs.find((d) => d.id === 'a').data(), { chave: 'a', nota: 5 })
  assert.equal(leituras.n, 2) // só a primeira leitura da coleção
})

test('lote: aplica set e delete na cópia; valor especial descarta e relê', async () => {
  const { real, leituras } = bancoFalso({ 'x/1': { v: 1 }, 'x/2': { v: 2 } })
  const fs = envolverFirestore(real, {})
  const col = fs.collection({}, 'x')
  await fs.getDocs(col)
  const lote = fs.writeBatch({})
  lote.set(fs.doc({}, 'x/3'), { v: 3 })
  lote.delete(fs.doc({}, 'x/1'))
  await lote.commit()
  assert.deepEqual((await fs.getDocs(col)).docs.map((d) => d.id).sort(), ['2', '3'])
  assert.equal(leituras.n, 2)
  class Especial {} // como deleteField()/arrayUnion(): não dá para aplicar localmente
  await fs.setDoc(fs.doc({}, 'x/2'), { v: new Especial() }, { merge: true })
  await fs.getDocs(col) // cópia descartada: relê
  assert.equal(leituras.n, 4)
})
