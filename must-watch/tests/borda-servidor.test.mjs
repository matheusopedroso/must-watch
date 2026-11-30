/*
 * Etapa 3: o servidor (previaLink) lê pela borda antes do Firestore — functions/bordaServidor.js.
 * Borda fora, lenta ou respondendo sem o carimbo: o Firestore, como antes.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { criarLeitor } = require('../functions/bordaServidor.js')

const resposta = (corpo, cabecalhos = {}, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (n) => cabecalhos[n.toLowerCase()] ?? null },
  json: async () => corpo,
})
const banco = (docs = {}, leituras = []) => ({
  collection: (c) => ({
    doc: (id) => ({
      get: async () => { leituras.push(`${c}/${id}`); const d = docs[`${c}/${id}`]; return { exists: Boolean(d), data: () => d } },
      collection: () => ({ get: async () => { leituras.push(`${c}/${id}/partes`); return { docs: (docs[`${c}/${id}/partes`] || []).map((x) => ({ data: () => x })) } } }),
    }),
  }),
})

test('documento aberto: vem da borda (convertido da REST), sem ler o banco', async () => {
  const leituras = []
  const pedidos = []
  const leitor = criarLeitor(banco({}, leituras), {
    buscar: async (url) => { pedidos.push(url); return resposta({ fields: { nome: { stringValue: 'Mauro Ramos' }, total: { integerValue: '12' } } }, { 'x-borda': '1', 'x-existe': '1' }) },
  })
  assert.deepEqual(await leitor.doc('dubladores', 1996790), { ok: true, dados: { nome: 'Mauro Ramos', total: 12 } })
  assert.deepEqual(pedidos, ['https://mustwatch.com.br/dados/doc/dubladores/1996790'])
  assert.deepEqual(leituras, [])
  assert.deepEqual(leitor.contagem, { borda: 1, banco: 0 })
})

test('a borda diz que não existe: não existe (sem ler o banco)', async () => {
  const leituras = []
  const leitor = criarLeitor(banco({}, leituras), { buscar: async () => resposta(null, { 'x-borda': '1', 'x-existe': '0' }) })
  assert.deepEqual(await leitor.doc('dublagens', 'filme:1'), { ok: true, dados: null })
  assert.deepEqual(leituras, [])
})

test('borda fora, com erro ou sem o carimbo (o Hosting devolveu o app): lê do banco', async () => {
  for (const buscar of [
    async () => { throw new Error('rede') },
    async () => resposta({}, {}, 502),
    async () => resposta({ fields: {} }, {}), // 200 sem X-Borda
  ]) {
    const leituras = []
    const leitor = criarLeitor(banco({ 'pessoas/7': { foto: '/a.jpg' } }, leituras), { buscar })
    assert.deepEqual(await leitor.doc('pessoas', 7), { ok: true, dados: { foto: '/a.jpg' } })
    assert.deepEqual(leituras, ['pessoas/7'])
    assert.deepEqual(leitor.contagem, { borda: 0, banco: 1 })
  }
})

test('coleção que não é aberta (estudios, colecoes, especiais) vai direto ao banco', async () => {
  const pedidos = []
  const leitor = criarLeitor(banco({ 'estudios/delart': { nome: 'Delart' } }), { buscar: async (u) => { pedidos.push(u); return null } })
  assert.deepEqual(await leitor.doc('estudios', 'delart'), { ok: true, dados: { nome: 'Delart' } })
  assert.deepEqual(pedidos, [])
})

test('sem banco e sem borda: ok false (a página sai sem essa parte)', async () => {
  const leitor = criarLeitor(null, { buscar: async () => null })
  assert.deepEqual(await leitor.doc('dublagens', 'filme:1'), { ok: false, dados: null })
})

test('partes do estúdio: pela borda; sem ela, as partes do banco', async () => {
  const borda = criarLeitor(banco(), {
    buscar: async (url) => {
      assert.equal(url, 'https://mustwatch.com.br/dados/estudio/delart')
      return resposta({ documents: [{ fields: { obras: { mapValue: { fields: { a: { integerValue: '1' } } } } } }] }, { 'x-borda': '1', 'x-existe': '1' })
    },
  })
  assert.deepEqual(await borda.partesDoEstudio('delart'), [{ obras: { a: 1 } }])
  const leituras = []
  const semBorda = criarLeitor(banco({ 'estudiosObras/delart/partes': [{ obras: { b: 2 } }] }, leituras), { buscar: async () => null })
  assert.deepEqual(await semBorda.partesDoEstudio('delart'), [{ obras: { b: 2 } }])
  assert.deepEqual(leituras, ['estudiosObras/delart/partes'])
})
