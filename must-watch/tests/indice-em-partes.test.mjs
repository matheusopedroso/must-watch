/*
 * Índice do dublador em partes — passo 1, a leitura (plano claude/plano-indice-dublador-em-partes.md).
 * Nenhum dublador tem partes ainda: sem "partes" no documento, tudo é como sempre (sem leitura a mais).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { juntarPartes, parteDaObra, partesDoIndice, partesPara, OBRAS_POR_PARTE, dubladorExpandido } from '@/utils/indiceCompacto'
import { dubladorDasPartes, caminhoDasPartesDoDublador } from '@/utils/dadosPublicos'
import { completarComPartes, lerIndiceDoDublador, docsComPartes } from '@/services/firebase/indiceDoDublador'

const require = createRequire(import.meta.url)
const servidor = require('../functions/indiceDublador.js')
const { criarLeitor } = require('../functions/bordaServidor.js')

const obra = (chave) => ({ titulo: chave, personagem: 'X' })
const muitas = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`filme:${i + 1}|${i + 7}`, obra(i)]))

test('parteDaObra: estável, dentro do intervalo e bem espalhada', () => {
  assert.equal(parteDaObra('filme:1717|14721', 0), 0)
  assert.equal(parteDaObra('filme:1717|14721', 1), 0)
  assert.equal(parteDaObra('filme:1717|14721', 3), parteDaObra('filme:1717|14721', 3))
  const contagem = [0, 0, 0]
  for (const chave of Object.keys(muitas(3000))) contagem[parteDaObra(chave, 3)]++
  for (const n of contagem) assert.ok(n > 800 && n < 1200, `parte com ${n} obras`)
})

test('partesDoIndice e partesPara', () => {
  assert.equal(partesDoIndice({}), 0)
  assert.equal(partesDoIndice({ partes: 3 }), 3)
  assert.equal(partesDoIndice({ partes: '2' }), 2)
  assert.equal(partesDoIndice({ partes: -1 }), 0)
  assert.equal(partesDoIndice({ partes: 999 }), 0) // lixo não vira centenas de leituras
  assert.equal(partesPara(900), 1)
  assert.equal(partesPara(1847), 2)
  assert.equal(partesPara(OBRAS_POR_PARTE * 3), 4)
})

test('juntarPartes: sem partes, o mesmo objeto; com partes, todas as obras (a parte vale mais)', () => {
  const doc = { nome: 'A', obras: { a: 1 } }
  assert.equal(juntarPartes(doc, [{ obras: { b: 2 } }]), doc)
  const dividido = { nome: 'A', partes: 2, obras: { a: { titulo: 'velho' } }, vozesAdicionais: { v: 1 } }
  const junto = juntarPartes(dividido, [{ obras: { a: { titulo: 'novo' }, b: obra('b') } }, { obras: { c: obra('c') } }])
  assert.deepEqual(Object.keys(junto.obras).sort(), ['a', 'b', 'c'])
  assert.equal(junto.obras.a.titulo, 'novo')
  assert.deepEqual(junto.vozesAdicionais, { v: 1 })
  assert.equal(juntarPartes(null), null)
})

test('dividir e juntar devolve o índice exato (o mesmo que dubladorExpandido via antes)', () => {
  const original = { nome: 'Mauro', foto: '/m.jpg', obras: muitas(1847) }
  const n = partesPara(1847)
  const partes = Array.from({ length: n }, () => ({ obras: {} }))
  for (const [k, v] of Object.entries(original.obras)) partes[parteDaObra(k, n)].obras[k] = v
  const principal = { nome: 'Mauro', foto: '/m.jpg', partes: n, obras: {} }
  const junto = juntarPartes(principal, partes)
  delete junto.partes
  assert.deepEqual(dubladorExpandido(junto), dubladorExpandido(original))
})

test('borda: o caminho das partes só aceita id de dublador', () => {
  assert.equal(caminhoDasPartesDoDublador('mw-fulano'), '/dados/partes/dubladores/mw-fulano')
  assert.equal(dubladorDasPartes('/dados/partes/dubladores/1996790'), '1996790')
  assert.equal(dubladorDasPartes('/dados/partes/dubladores/../x'), null)
  assert.equal(dubladorDasPartes('/dados/partes/estudios/delart'), null)
})

// um Firestore de mentira para o app (contexto.firestore) e para o servidor (db.collection)
function banco(docs, leituras = []) {
  const firestore = {
    doc: (_db, ...caminho) => ({ caminho: caminho.join('/') }),
    collection: (_db, ...caminho) => ({ caminho: caminho.join('/') }),
    getDoc: async (ref) => { leituras.push(ref.caminho); const d = docs[ref.caminho]; return { exists: () => Boolean(d), data: () => d } },
    getDocs: async (ref) => { leituras.push(ref.caminho); return { docs: (docs[ref.caminho] || []).map((x) => ({ data: () => x })) } },
  }
  const db = {
    collection: (c) => ({
      doc: (id) => ({
        get: async () => { leituras.push(`${c}/${id}`); const d = docs[`${c}/${id}`]; return { exists: Boolean(d), data: () => d } },
        collection: (sub) => ({ get: async () => { leituras.push(`${c}/${id}/${sub}`); return { docs: (docs[`${c}/${id}/${sub}`] || []).map((x) => ({ data: () => x })) } } }),
      }),
    }),
  }
  return { contexto: { db: {}, firestore }, db }
}
const DOCS = {
  'dubladores/1': { nome: 'Pequeno', obras: { 'filme:1|2': obra(1) } },
  'dubladores/2': { nome: 'Grande', partes: 2, obras: {} },
  'dubladores/2/partes': [{ obras: { 'filme:3|4': obra(3) } }, { obras: { 'serie:5|6': obra(5) } }],
}

test('app: quem não tem partes custa 1 leitura; o dividido vem inteiro', async () => {
  const leituras = []
  const { contexto } = banco(DOCS, leituras)
  assert.deepEqual(Object.keys((await lerIndiceDoDublador(contexto, 1)).obras), ['filme:1|2'])
  assert.deepEqual(leituras, ['dubladores/1'])
  const grande = await lerIndiceDoDublador(contexto, 2)
  assert.deepEqual(Object.keys(grande.obras).sort(), ['filme:3|4', 'serie:5|6'])
  assert.equal(await lerIndiceDoDublador(contexto, 9), null)
  assert.equal(await completarComPartes(contexto, 1, DOCS['dubladores/1']), DOCS['dubladores/1'])
  const lista = await docsComPartes(contexto, [{ id: '1', data: () => DOCS['dubladores/1'] }, { id: '2', data: () => DOCS['dubladores/2'] }])
  assert.equal(Object.keys(lista[1].data().obras).length, 2)
})

test('servidor: comPartes e lerDubladorCompleto (a rotina, a cópia, os avisos)', async () => {
  const leituras = []
  const { db } = banco(DOCS, leituras)
  const docs = await servidor.comPartes(db, [{ id: '1', data: () => DOCS['dubladores/1'] }, { id: '2', data: () => DOCS['dubladores/2'] }])
  assert.equal(Object.keys(docs[1].data().obras).length, 2)
  assert.deepEqual(leituras, ['dubladores/2/partes']) // só o dividido leu a mais
  const completo = await servidor.lerDubladorCompleto(db, 2)
  assert.equal(completo.obras['serie:5|6'].titulo, 5)
  assert.equal(await servidor.lerDubladorCompleto(db, 9), null)
})

test('servidor pela borda: partes do dublador vêm do Worker; sem ele, do banco', async () => {
  const pedidos = []
  const leitor = criarLeitor(null, {
    buscar: async (url) => {
      pedidos.push(url)
      return { ok: true, headers: { get: (n) => ({ 'x-borda': '1', 'x-existe': '1' })[n] ?? null }, json: async () => ({ documents: [{ fields: { obras: { mapValue: { fields: { a: { integerValue: '1' } } } } } }] }) }
    },
  })
  assert.deepEqual(await leitor.partesDoDublador('2'), [{ obras: { a: 1 } }])
  assert.deepEqual(pedidos, ['https://mustwatch.com.br/dados/partes/dubladores/2'])
  const { db } = banco(DOCS)
  assert.equal((await criarLeitor(db, { buscar: async () => null }).partesDoDublador('2')).length, 2)
})
