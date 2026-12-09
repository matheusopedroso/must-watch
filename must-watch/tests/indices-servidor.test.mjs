import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { listaDeDubladores } from '@/services/firebase/pessoas'
import { montarIndiceBusca } from '@/utils/indiceBusca'

const require = createRequire(import.meta.url)
const servidor = require('../functions/indices.js')

// documentos no formato do Firestore (data()) com casos de borda
const docs = [
  { id: '1', data: () => ({ nome: ' Guilherme Briggs ', obras: {
    'filme:1|10': { chave: 'filme:1', titulo: 'Um título muito comprido que passa de quarenta letras com certeza', estudio: 'Delart', dubladorFoto: '/abc.jpg' },
    'filme:1|11': { chave: 'filme:1', titulo: 'repetido', estudio: 'Álamo' },
    'serie:2|12': { chave: 'serie:2', titulo: 'Lost', estudio: 'Herbert Richers' },
    'filme:3|13': { chave: 'filme:3', titulo: 'Matrix', estudio: 'Dublavideo' },
    'filme:4|14': { chave: 'filme:4', titulo: 'Toy Story', estudio: 'Delart' },
  } }) },
  { id: 'mw-ana', data: () => ({ nome: 'Ana', obras: { 'filme:9|1': { chave: 'filme:9', titulo: 'A', dubladorFoto: 'https://x.org/a.png' } } }) },
  { id: '3', data: () => ({ nome: '', obras: {} }) },
  { id: '4', data: () => ({ nome: 'Sem obras' }) },
]

test('servidor e app geram a mesma lista de dubladores', () => {
  assert.deepEqual(servidor.listaDeDubladores(docs), listaDeDubladores(docs))
})

test('servidor e app geram o mesmo índice da Busca', () => {
  const lista = listaDeDubladores(docs)
  assert.equal(JSON.stringify(servidor.montarIndiceBusca(lista)), JSON.stringify(montarIndiceBusca(lista)))
})

test('cobertura conta obras, vínculos, origens e dubladores de dublagens/', () => {
  const dublagens = [
    { id: 'filme:1', data: () => ({ chave: 'filme:1', fonte: { url: 'https://dublagem.fandom.com/wiki/X' }, atores: {
      10: { lista: [{ id: 1, nome: 'A', estudio: 'Delart', origem: 'wiki' }, { nome: 'Márcio Simões', origem: 'manual' }] },
    } }) },
    { id: 'serie:2', data: () => ({ chave: 'serie:2', atores: { 11: { lista: [{ id: 1, nome: 'A' }] } } }) },
    { id: 'filme:3', data: () => ({ chave: 'filme:3', atores: { 12: { lista: [] } } }) },
  ]
  assert.deepEqual(servidor.calcularCobertura(dublagens), {
    obras: 2, filmes: 1, series: 1, obrasWiki: 1, vinculos: 3, comEstudio: 1,
    porOrigem: { manual: 1, ficha: 0, sugestao: 0, wiki: 1, dublanet: 0, anilist: 0, sem: 1 }, dubladores: 2,
  })
})

test('vínculos soltos: entrada do índice sem par na obra é encontrada e removida da cópia', () => {
  const dublagens = [
    { id: 'filme:1', data: () => ({ chave: 'filme:1', atores: {
      10: { lista: [{ id: 1, nome: 'A' }] },
      11: { id: 7, nome: 'Formato antigo' },
      12: { lista: [{ nome: 'Márcio Simões' }] },
    } }) },
  ]
  const dubladores = [
    { id: '1', data: () => ({ nome: 'A', obras: {
      'filme:1|10': { chave: 'filme:1', atorId: 10, titulo: 'X' },   // ok
      'filme:1|99': { chave: 'filme:1', atorId: 99, titulo: 'X' },   // ator não tem este dublador
      'filme:2|10': { chave: 'filme:2', atorId: 10, titulo: 'Y' },   // obra sem dublagem
    } }) },
    { id: '7', data: () => ({ nome: 'Antigo', obras: { 'filme:1|11': { chave: 'filme:1', atorId: 11 } } }) },
    { id: 'mw-marcio-simoes', data: () => ({ nome: 'Márcio', obras: { 'filme:1|12': { atorNome: 'só renomeado' } } }) },
  ]
  const r = servidor.encontrarOrfaos(dubladores, dublagens)
  // filme:2: obra sem o dublador → apaga; filme:1|99: ele está no filme com outro ator → só revisar
  assert.deepEqual(r.orfaos.map((o) => `${o.dubladorId}:${o.chaveIndice}`), ['1:filme:2|10'])
  assert.deepEqual(r.revisar.map((o) => `${o.dubladorId}:${o.chaveIndice}`), ['1:filme:1|99'])
  assert.equal(r.totalIndice, 5)
  assert.equal(r.faltando, 0)
  const limpos = servidor.semOrfaos(dubladores, r.orfaos)
  assert.deepEqual(Object.keys(limpos[0].data().obras), ['filme:1|10', 'filme:1|99'])
  assert.equal(limpos[1], dubladores[1]) // sem sobras: o mesmo documento
})

test('vínculo na obra sem entrada no índice é contado como faltando', () => {
  const dublagens = [{ id: 'filme:1', data: () => ({ atores: { 10: { lista: [{ id: 1, nome: 'A' }, { id: 2, nome: 'B' }] } } }) }]
  const dubladores = [{ id: '1', data: () => ({ nome: 'A', obras: { 'filme:1|10': { chave: 'filme:1', atorId: 10 } } }) }]
  const r = servidor.encontrarOrfaos(dubladores, dublagens)
  assert.equal(r.orfaos.length, 0)
  assert.equal(r.faltando, 1)
  assert.deepEqual(r.exemplosFaltando, ['B → filme:1 (ator 10)']) // e diz qual
})
