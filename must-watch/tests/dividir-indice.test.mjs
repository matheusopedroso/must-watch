/*
 * Passo 3 do índice em partes: dividir UM dublador (functions/dividirIndice.js) e o registro conferido pela rotina.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { juntarPartes, dubladorExpandido, parteDaObra, entradaParaGravar } from '@/utils/indiceCompacto'

const require = createRequire(import.meta.url)
const { planoDeDivisao, dividirIndice, conferirRegistroDePartes } = require('../functions/dividirIndice.js')

const APAGAR = { __apagar: true }
const entrada = (i) => entradaParaGravar({ chave: `filme:${i}`, tipo: 'filme', id: i, atorId: i + 1000, atorNome: `Ator ${i}`, titulo: `Filme ${i}`, estudio: 'Delart', personagem: `P${i}`, atualizadoEm: 1 }, () => APAGAR)
const indice = (n) => ({ id: 7, nome: 'Mauro Ramos', foto: '/m.jpg', vozesAdicionais: { 'serie:1': { titulo: 'S' } }, obras: Object.fromEntries(Array.from({ length: n }, (_, i) => [`filme:${i + 1}|${i + 1001}`, entrada(i + 1)])) })

test('plano: divide em partes que voltam exatamente ao índice de hoje', () => {
  const dados = indice(1938)
  const p = planoDeDivisao(dados, 5)
  assert.equal(p.ok, true)
  assert.equal(p.n, 3)
  assert.equal(p.partes.reduce((s, x) => s + Object.keys(x.obras).length, 0), 1938)
  for (const [i, parte] of p.partes.entries()) {
    assert.deepEqual(Object.keys(parte).sort(), ['atualizadoEm', 'obras']) // o que as regras da parte aceitam
    for (const k of Object.keys(parte.obras)) assert.equal(parteDaObra(k, 3), i)
    assert.ok(Object.keys(parte.obras).length <= 2600)
  }
  const perfil = { ...dados }
  delete perfil.obras
  const junto = juntarPartes({ ...perfil, partes: 3 }, p.partes)
  delete junto.partes
  assert.deepEqual(dubladorExpandido(junto), dubladorExpandido(dados))
  assert.ok(p.principalBytes < 10_000)
  assert.ok(Math.max(...p.partesBytes) < p.originalBytes / 2)
})

test('plano: recusa quem não existe, já é dividido ou é pequeno', () => {
  assert.equal(planoDeDivisao(null).ok, false)
  assert.match(planoDeDivisao({ ...indice(1938), partes: 3 }).motivo, /já é dividido/)
  assert.match(planoDeDivisao(indice(500)).motivo, /mínimo/)
  assert.equal(planoDeDivisao(indice(1000)).n, 2) // a partir do mínimo, já são 2 partes (1000 × 1,25 > 1200)
})

/* um banco de mentira com lote */
function banco(principal) {
  const docs = new Map(principal ? [['dubladores/7', { dados: structuredClone(principal), updateTime: 'T1' }]] : [])
  const lotes = []
  const ref = (caminho) => ({
    path: caminho,
    get: async () => { const d = docs.get(caminho); return { exists: Boolean(d), data: () => d && structuredClone(d.dados), updateTime: d?.updateTime } },
    collection: (c) => ({ doc: (id) => ref(`${caminho}/${c}/${id}`) }),
    set: async (v) => { docs.set(caminho, { dados: v }) },
  })
  return {
    docs, lotes,
    doc: ref,
    collection: (c) => ({ doc: (id) => ref(`${c}/${id}`) }),
    batch: () => {
      const ops = []
      return {
        set: (r, v, o) => ops.push(['set', r.path, v, o]),
        update: (r, v, o) => ops.push(['update', r.path, v, o]),
        commit: async () => { lotes.push(ops) },
      }
    },
  }
}

test('dividir: sem gravar só o plano (1 leitura, nenhum lote); com gravar, 1 lote atômico com N+2 gravações', async () => {
  const db = banco(indice(1938))
  const FieldValue = { delete: () => APAGAR }
  const plano = await dividirIndice(db, '7', { gravar: false, FieldValue, agora: 9 })
  assert.equal(plano.ok, true)
  assert.equal(plano.gravado, false)
  assert.equal(db.lotes.length, 0)
  assert.deepEqual(plano.entradasPorParte.reduce((a, b) => a + b, 0), 1938)

  const r = await dividirIndice(db, '7', { gravar: true, FieldValue, agora: 9 })
  assert.equal(r.gravado, true)
  assert.equal(db.lotes.length, 1)
  const [ops] = db.lotes
  assert.equal(ops.length, r.n + 2)
  const partes = ops.filter(([, c]) => c.startsWith('dubladores/7/partes/'))
  assert.deepEqual(partes.map(([op, c, , o]) => [op, c, o]), [0, 1, 2].map((n) => ['set', `dubladores/7/partes/${n}`, undefined]))
  const principal = ops.find(([, c]) => c === 'dubladores/7')
  assert.deepEqual(principal, ['update', 'dubladores/7', { partes: 3, obras: APAGAR, partesDesde: 9 }, { lastUpdateTime: 'T1' }])
  const registro = ops.find(([, c]) => c === 'indices/partesDosDubladores')
  assert.deepEqual(registro, ['set', 'indices/partesDosDubladores', { dubladores: { 7: 3 }, atualizadoEm: 9 }, { merge: true }])
})

test('dividir: dublador pequeno ou inexistente não grava nada', async () => {
  const db = banco(indice(300))
  const r = await dividirIndice(db, '7', { gravar: true, FieldValue: { delete: () => APAGAR } })
  assert.equal(r.ok, false)
  assert.equal(db.lotes.length, 0)
  assert.equal((await dividirIndice(banco(null), '7', { gravar: true })).ok, false)
})

test('rotina: o registro fica igual aos documentos (grava só se mudou)', async () => {
  const db = banco(null)
  const docs = [{ id: '7', data: () => ({ partes: 3 }) }, { id: '8', data: () => ({}) }]
  assert.deepEqual(await conferirRegistroDePartes(db, docs, { gravar: true, agora: 1 }), { mudou: true, dubladores: 1 })
  assert.deepEqual(db.docs.get('indices/partesDosDubladores').dados, { dubladores: { 7: 3 }, atualizadoEm: 1 })
  assert.deepEqual(await conferirRegistroDePartes(db, docs, { gravar: true, agora: 2 }), { mudou: false, dubladores: 1 })
  assert.equal(db.docs.get('indices/partesDosDubladores').dados.atualizadoEm, 1)
  assert.deepEqual(await conferirRegistroDePartes(db, [], { gravar: false }), { mudou: true, dubladores: 0 })
  assert.deepEqual(db.docs.get('indices/partesDosDubladores').dados.dubladores, { 7: 3 }) // sem gravar, não mexe
})

test('rotina: divide sozinha quem passou de 1.500 (o maior primeiro, até 5), pula o que já é dividido', async () => {
  const { candidatosParaDividir, dividirOsGrandes, LIMITE_PARA_DIVIDIR, MAX_POR_ROTINA } = require('../functions/dividirIndice.js')
  assert.equal(LIMITE_PARA_DIVIDIR, 1500)
  assert.equal(MAX_POR_ROTINA, 5)
  const doc = (id, n, extra = {}) => ({ id, data: () => ({ ...indice(n), ...extra }) })
  const docs = [doc('1', 1600), doc('2', 1499), doc('3', 2000, { partes: 2 }), doc('4', 1800)]
  assert.deepEqual(candidatosParaDividir(docs).map((c) => c.id), ['4', '1'])
  // simulando: não lê nem grava
  const db = banco(null)
  const simulado = await dividirOsGrandes(db, docs, { gravar: false })
  assert.deepEqual(simulado.divididos.map((d) => d.id), ['4', '1'])
  assert.equal(db.lotes.length, 0)
  // gravando: cada um relido e gravado no seu lote; quem falhar fica para o próximo
  const db2 = banco(indice(1600)) // só o "7" existe no banco de mentira
  const r = await dividirOsGrandes(db2, [doc('7', 1600), doc('9', 1700)], { gravar: true, FieldValue: { delete: () => APAGAR } })
  assert.deepEqual(r.divididos.map((d) => [d.id, d.n]), [['7', 2]])
  assert.deepEqual(r.pulados.map((d) => d.id), ['9'])
  assert.equal(db2.lotes.length, 1)
})
