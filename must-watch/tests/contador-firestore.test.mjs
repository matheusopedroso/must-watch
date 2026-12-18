/* O contador do script (scripts/contadorFirestore.cjs): conta por coleção sem mudar o que é lido ou gravado */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { instalarContador, colecaoDe } = require('../scripts/contadorFirestore.cjs')

// um Firestore de mentira com a mesma forma das classes do Admin SDK
function bancoFalso() {
  class Query { constructor(c) { this._c = c } async get() { return { size: this._c === 'vazia' ? 0 : 3, docs: [] } } }
  class CollectionReference extends Query { constructor(c) { super(c); this._queryOptions = { parentPath: { relativeName: '' }, collectionId: c } } }
  class DocumentReference { constructor(p) { this.path = p } async get() { return { exists: true, ref: this } } }
  class WriteBatch { set() { return this } update() { return this } create() { return this } delete() { return this } }
  class Firestore {
    doc(p) { return new DocumentReference(p) }
    collection(c) { return new CollectionReference(c) }
    batch() { return new WriteBatch() }
    async getAll(...refs) { return refs.map((ref) => ({ ref })) }
  }
  return new Firestore()
}

test('o caminho vira a coleção sem os ids', () => {
  assert.equal(colecaoDe('dubladores/123/partes/0'), 'dubladores/partes')
  assert.equal(colecaoDe('admin/loteDublanet'), 'admin')
})

test('conta leituras (get, getAll, consulta) e gravações (set/update/delete) por coleção', async () => {
  const db = bancoFalso()
  const contador = instalarContador(db)
  await db.doc('dublagens/filme:1').get()
  await db.getAll(db.doc('dubladores/1'), db.doc('dubladores/2/partes/0'))
  await db.collection('estudios').get()
  await db.collection('vazia').get() // consulta vazia: 1 leitura
  const lote = db.batch()
  lote.set(db.doc('dubladores/1'), {}).update(db.doc('dubladores/1'), {}).delete(db.doc('atoresDublados/9'))
  const r = contador.resumo()
  assert.equal(r.leituras, 1 + 2 + 3 + 1)
  assert.equal(r.gravacoes, 3)
  assert.deepEqual(r.porColecao.dubladores, { leituras: 1, gravacoes: 2 })
  assert.deepEqual(r.porColecao['dubladores/partes'], { leituras: 1, gravacoes: 0 })
  assert.match(contador.texto(), /^7 leituras, 3 gravações · /)
  assert.equal(instalarContador(db), contador) // instalar de novo não conta em dobro
})
