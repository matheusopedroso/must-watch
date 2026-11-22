/*
 * functions/lerEmPartes.js: a rotina de domingo lê as coleções em páginas e guarda só documentos
 * leves (dados decodificados uma vez). Banco de mentira: uma coleção ordenada por id.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { lerColecaoEmPartes, documentoLeve } = require('../functions/lerEmPartes.js')

function bancoDeMentira(total) {
  const todos = Array.from({ length: total }, (_, i) => {
    const id = `d${String(i).padStart(4, '0')}`
    let decodificacoes = 0
    return { id, ref: { path: `x/${id}` }, updateTime: i, data: () => { decodificacoes++; return { n: i } }, vezes: () => decodificacoes }
  })
  const paginas = []
  const consulta = (depois = null, limite = Infinity) => ({
    orderBy: () => consulta(depois, limite),
    limit: (n) => consulta(depois, n),
    startAfter: (snap) => consulta(snap.id, limite),
    get: async () => {
      const docs = todos.filter((d) => depois === null || d.id > depois).slice(0, limite)
      paginas.push(docs.length)
      return { docs }
    },
  })
  return { db: { collection: () => consulta() }, todos, paginas }
}

test('lerColecaoEmPartes: todas as páginas, na ordem, sem repetir nem pular', async () => {
  const { db, todos, paginas } = bancoDeMentira(1001)
  const r = await lerColecaoEmPartes(db, 'dublagens', { porPagina: 400, idDoDocumento: 'id' })
  assert.equal(r.size, 1001)
  assert.deepEqual(r.docs.map((d) => d.id), todos.map((d) => d.id))
  assert.deepEqual(paginas, [400, 400, 201])
})

test('lerColecaoEmPartes: página exata no fim faz uma consulta vazia a mais (e para)', async () => {
  const { db, paginas } = bancoDeMentira(800)
  const r = await lerColecaoEmPartes(db, 'x', { porPagina: 400, idDoDocumento: 'id' })
  assert.equal(r.size, 800)
  assert.deepEqual(paginas, [400, 400, 0])
  assert.equal((await lerColecaoEmPartes(bancoDeMentira(0).db, 'x', { idDoDocumento: 'id' })).size, 0)
})

test('documentoLeve: decodifica uma vez; data() e get() devolvem o mesmo', () => {
  const { todos } = bancoDeMentira(1)
  const leve = documentoLeve(todos[0])
  assert.equal(leve.data(), leve.data())
  assert.equal(leve.get('n'), 0)
  assert.equal(leve.exists, true)
  assert.equal(leve.ref.path, 'x/d0000')
  assert.equal(todos[0].vezes(), 1)
})
