/*
 * Pendências da importação: a regra (utils/pendenciasDublagem.js) e a rotina do servidor
 * (functions/pendencias.js) com um Firestore de mentira na memória e o TMDB simulado.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  aplicarNoIndicePendencias, aplicarPlano, idDaPendencia, juntarPendencias, lerIndicePendencias, linkElencoNoTmdb,
  obrasParaConferir, pendenciaDaLinha, planejarPendencias, rotuloDaSugestao,
} from '@/utils/pendenciasDublagem'

const require = createRequire(import.meta.url)

const MARCELO = { id: 101, nome: 'Marcelo Campos', estudio: 'VSI', origem: 'ficha' }
const linhaSemAtor = (original, personagem = null, origem = 'ficha') => ({ linha: { original, personagem }, origem, situacao: 'sem-ator' })

test('pendência: a linha sem ator vira item com id estável e a lista pronta; sem dublador, nada', () => {
  const item = pendenciaDaLinha(linhaSemAtor('Kittisak'), [MARCELO], 5)
  assert.deepEqual(item, { original: 'Kittisak', originais: [], personagem: null, origem: 'ficha', lista: [MARCELO], em: 5, id: 'kittisak' })
  assert.equal(idDaPendencia({ original: 'Kittisák' }), 'kittisak') // acento não muda o id
  assert.equal(pendenciaDaLinha(linhaSemAtor('Kittisak'), []), null)
  assert.equal(pendenciaDaLinha(linhaSemAtor('Neo', 'Neo', 'wiki'), [MARCELO]).origem, 'wiki')
})

test('pendência: reimportar troca o mesmo item, tira os resolvidos e apaga a sugestão velha', () => {
  const a = { id: 'a', original: 'A', lista: [MARCELO], sugestao: { atorId: 1 } }
  const b = { id: 'b', original: 'B', lista: [MARCELO] }
  const novoA = { id: 'a', original: 'A', lista: [{ nome: 'Outro' }] }
  assert.deepEqual(juntarPendencias([a, b], [novoA], ['b']), [{ ...novoA, sugestao: null }])
  assert.deepEqual(juntarPendencias([a], [], []), [a])
})

const ELENCO = [
  { id: 1, nome: 'Tanawat Tantiwaleeawat', personagem: 'Uncle Phol', foto: '/t.jpg' },
  { id: 4, nome: 'Laksanayaporn Sriutta', personagem: 'Aunt Thon', foto: null },
  { id: 8, nome: 'Sutree Chanachai', personagem: 'Uncle Mok', foto: null },
  { id: 20, nome: 'Novo Ator', personagem: 'Kittisak', foto: '/n.jpg' },
]

test('plano: grava o certo sem voz; parecido, ator com voz e ator repetido viram sugestão; o resto espera', () => {
  const itens = [
    { id: 'kittisak', original: 'Kittisak', origem: 'ficha', lista: [MARCELO] },
    { id: 'thorn', original: 'Thorn', origem: 'ficha', lista: [MARCELO] },
    { id: 'mok', original: 'Mok', origem: 'ficha', lista: [MARCELO] },
    { id: 'somkiat', original: 'Somkiat', origem: 'ficha', lista: [MARCELO] },
    { id: 'tio-mok', original: 'Tio Mok', origem: 'ficha', lista: [MARCELO] },
  ]
  const plano = planejarPendencias(itens, ELENCO, new Set(['8']))
  assert.deepEqual(plano.gravar.map(({ item, ator }) => [item.id, ator.id, ator.personagem]), [['kittisak', 20, 'Kittisak']])
  assert.deepEqual(plano.sugerir.map(({ item, sugestao }) => [item.id, sugestao.atorId, sugestao.motivo]), [
    ['thorn', 4, 'parecido'], ['mok', 8, 'ja-tem-voz'], ['tio-mok', 8, 'ja-tem-voz'],
  ])
  assert.deepEqual(plano.restam.map((i) => i.id), ['somkiat'])

  const depois = aplicarPlano(itens, plano)
  assert.deepEqual(depois.map((i) => [i.id, i.sugestao?.motivo || null]), [['thorn', 'parecido'], ['mok', 'ja-tem-voz'], ['somkiat', null], ['tio-mok', 'ja-tem-voz']])

  // dois itens no mesmo ator sem voz: o primeiro grava, o segundo pergunta
  const dois = planejarPendencias([{ id: 'p1', original: 'Phol', origem: 'ficha' }, { id: 'p2', original: 'Tio Phol', origem: 'ficha' }], ELENCO)
  assert.deepEqual([dois.gravar.length, dois.sugerir[0]?.sugestao.motivo], [1, 'repetido'])
  // linha da wiki: pelo nome do ator
  assert.equal(planejarPendencias([{ id: 'w', original: 'Novo Ator', personagem: 'Kit', origem: 'wiki' }], ELENCO).gravar[0].ator.id, 20)
})

test('índice: aplica, marca a visita, tira a obra vazia e ordena pela visita mais antiga', () => {
  const obra = { tipo: 'filme', id: 1741201, titulo: 'O Caso Chompoo', ano: '2026' }
  let doc = aplicarNoIndicePendencias(null, [{ chave: 'filme:1741201', obra, itens: [{ id: 'a', original: 'A', lista: [MARCELO] }] }], 10)
  assert.equal(doc.total, 1)
  const entrada = lerIndicePendencias(doc)['filme:1741201']
  assert.deepEqual(entrada, { titulo: 'O Caso Chompoo', tipo: 'filme', id: 1741201, ano: '2026', desde: 10, conferidoEm: null, itens: [{ id: 'a', original: 'A' }] })
  doc = aplicarNoIndicePendencias(doc, [{ chave: 'serie:2', obra: { tipo: 'serie', id: 2, titulo: 'S' }, itens: [{ id: 'b', original: 'B' }] }], 20)
  doc = aplicarNoIndicePendencias(doc, [{ chave: 'filme:1741201', conferidoEm: 30 }, { chave: 'filme:9', conferidoEm: 30 }], 30)
  assert.deepEqual(obrasParaConferir(doc).map((o) => o.chave), ['serie:2', 'filme:1741201'])
  assert.equal(lerIndicePendencias(doc)['filme:1741201'].desde, 10)
  doc = aplicarNoIndicePendencias(doc, [{ chave: 'serie:2', itens: [] }], 40)
  assert.deepEqual(Object.keys(lerIndicePendencias(doc)), ['filme:1741201'])
  assert.deepEqual(lerIndicePendencias({ dados: '{quebrado' }), {})
})

test('links e textos: elenco no TMDB e a sugestão no Admin', () => {
  assert.equal(linkElencoNoTmdb('filme:1741201'), 'https://www.themoviedb.org/movie/1741201/edit?active_nav_item=cast')
  assert.equal(linkElencoNoTmdb('serie:96677'), 'https://www.themoviedb.org/tv/96677/edit?active_nav_item=cast')
  assert.equal(linkElencoNoTmdb('x'), null)
  assert.equal(rotuloDaSugestao({ nome: 'Laksanayaporn Sriutta', personagem: 'Aunt Thon', motivo: 'parecido' }), 'Laksanayaporn Sriutta como “Aunt Thon” (personagem parecido): é ele?')
  assert.match(rotuloDaSugestao({ nome: 'X', motivo: 'ja-tem-voz' }), /somar estas vozes/)
})

/* ───────────── a rotina do servidor ───────────── */

function bancoNaMemoria(inicial = {}) {
  const dados = new Map(Object.entries(inicial).map(([k, v]) => [k, structuredClone(v)]))
  const snap = (path) => ({ exists: dados.has(path), data: () => structuredClone(dados.get(path)), ref: { path } })
  const juntar = (a, b) => {
    const r = { ...(a || {}) }
    for (const [k, v] of Object.entries(b)) r[k] = v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' ? juntar(r[k], v) : v
    return r
  }
  const doc = (path) => ({ path, get: async () => snap(path) })
  return {
    dados,
    doc,
    async runTransaction(fn) {
      const escritas = []
      const t = {
        get: async (ref) => snap(ref.path),
        getAll: async (...refs) => refs.map((r) => snap(r.path)),
        set: (ref, valor, opcoes) => escritas.push(() => dados.set(ref.path, opcoes?.merge ? juntar(dados.get(ref.path), valor) : structuredClone(valor))),
        delete: (ref) => escritas.push(() => dados.delete(ref.path)),
      }
      const r = await fn(t)
      escritas.forEach((e) => e())
      return r
    },
  }
}

test('servidor: grava o ator que apareceu, deixa o parecido como sugestão e atualiza o índice', async () => {
  const { conferirPendencias } = require('../functions/pendencias.js')
  const obra = { tipo: 'filme', id: 1741201, titulo: 'O Caso Chompoo', ano: '2026' }
  const itens = [
    { id: 'kittisak', original: 'Kittisak', originais: [], personagem: null, origem: 'ficha', lista: [MARCELO], em: 1 },
    { id: 'thorn', original: 'Thorn', originais: [], personagem: null, origem: 'ficha', lista: [{ nome: 'Cláudia Carli', origem: 'ficha' }], em: 1 },
    { id: 'somkiat', original: 'Somkiat', originais: [], personagem: null, origem: 'ficha', lista: [{ nome: 'Marco Antônio Abreu', origem: 'ficha' }], em: 1 },
  ]
  const db = bancoNaMemoria({
    'pendencias/filme:1741201': { chave: 'filme:1741201', obra, itens },
    'indices/pendencias': aplicarNoIndicePendencias(null, [{ chave: 'filme:1741201', obra, itens }], 1),
  })
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    title: 'O Caso Chompoo', release_date: '2026-03-01', poster_path: '/p.jpg',
    credits: { cast: [
      { id: 20, name: 'Novo Ator', character: 'Kittisak', profile_path: '/n.jpg' },
      { id: 4, name: 'Laksanayaporn Sriutta', character: 'Aunt Thon' },
    ] },
  }) })
  try {
    const r = await conferirPendencias(db, 'chave', { FieldValue: { delete: () => '__apagar' }, logger: { info() {}, warn() {} }, agora: 100 })
    assert.deepEqual(r, { obras: 1, gravados: 1, sugeridos: 1 })
  } finally {
    globalThis.fetch = fetchOriginal
  }
  const dublagem = db.dados.get('dublagens/filme:1741201')
  assert.equal(dublagem.atores['20'].lista[0].nome, 'Marcelo Campos')
  assert.equal(dublagem.revisao.status, 'automatica') // entra em "Para conferir"
  assert.ok(db.dados.has('atoresDublados/20'))
  const pendentes = db.dados.get('pendencias/filme:1741201').itens
  assert.deepEqual(pendentes.map((i) => [i.id, i.sugestao?.atorId || null]), [['thorn', 4], ['somkiat', null]])
  const indice = lerIndicePendencias(db.dados.get('indices/pendencias'))['filme:1741201']
  assert.deepEqual([indice.conferidoEm, indice.itens.length, indice.itens[0].lista], [100, 2, undefined])
})

test('servidor: sem nada casando, só marca a visita (não abre a obra)', async () => {
  const { conferirPendencias } = require('../functions/pendencias.js')
  const obra = { tipo: 'serie', id: 2, titulo: 'S' }
  const itens = [{ id: 'x', original: 'Ninguém', origem: 'ficha', lista: [MARCELO] }]
  const db = bancoNaMemoria({ 'indices/pendencias': aplicarNoIndicePendencias(null, [{ chave: 'serie:2', obra, itens }], 1) })
  const lidos = []
  const doc = db.doc
  db.doc = (path) => { lidos.push(path); return doc(path) }
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ name: 'S', aggregate_credits: { cast: [{ id: 9, name: 'Outro', roles: [{ character: 'Outro' }] }] } }) })
  try {
    const r = await conferirPendencias(db, 'chave', { FieldValue: { delete: () => null }, logger: { info() {}, warn() {} }, agora: 50 })
    assert.deepEqual(r, { obras: 1, gravados: 0, sugeridos: 0 })
  } finally {
    globalThis.fetch = fetchOriginal
  }
  assert.deepEqual(lidos, ['indices/pendencias'])
  assert.equal(lerIndicePendencias(db.dados.get('indices/pendencias'))['serie:2'].conferidoEm, 50)
})

test('regras: pendências só do admin, com a chave e um teto de itens', async () => {
  const { readFileSync } = await import('node:fs')
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /pendencias/{chave}'), regras.indexOf('match /edicoes/{id}'))
  assert.match(bloco, /allow read, delete: if isAdmin\(\);/)
  assert.match(bloco, /request\.resource\.data\.chave == chave/)
  assert.match(bloco, /itens\.size\(\) <= 60/)
})
