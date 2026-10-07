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
    porOrigem: { manual: 1, ficha: 0, sugestao: 0, wiki: 1, sem: 1 }, dubladores: 2,
  })
})
