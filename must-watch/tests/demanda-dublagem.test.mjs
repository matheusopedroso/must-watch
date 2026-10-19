/* Fila pelos testadores: a contagem (servidor) e a leitura (app) — functions/demandaDublagem.js e utils/demandaDublagem.js */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lerDemanda, sinaisDaDemanda } from '@/utils/demandaDublagem'

const require = createRequire(import.meta.url)
const { contarDemanda, chaveDoItem } = require('../functions/demandaDublagem.js')

test('chaveDoItem: chave pronta, ou tipo e id (temporada vale a série)', () => {
  assert.equal(chaveDoItem({ chave: 'filme:603' }), 'filme:603')
  assert.equal(chaveDoItem({ tipo: 'temporada', id: 1399, temporada: 2 }), 'serie:1399')
  assert.equal(chaveDoItem({ tipo: 'dublador', id: 7339 }), null)
  assert.equal(chaveDoItem({ chave: 'pessoa:1' }), null)
})

test('contarDemanda: pessoas distintas, sem o que já tem voz, quem quer ver pesa mais que quem viu', () => {
  const itens = contarDemanda({
    listas: [
      { uid: 'a', itens: [{ chave: 'filme:1', titulo: 'Um', poster: '/1', ano: '2020' }, { chave: 'filme:2', titulo: 'Dois' }] },
      { uid: 'a', itens: [{ chave: 'filme:1', titulo: 'Um' }] }, // a mesma pessoa em duas listas conta uma vez
      { uid: 'b', itens: [{ chave: 'filme:1', titulo: 'Um' }, { chave: 'filme:9', titulo: 'Já dublado' }] },
    ],
    historico: [
      { uid: 'c', item: { chave: 'filme:2', titulo: 'Dois' } },
      { uid: 'c', item: { chave: 'filme:3', titulo: 'Três' } },
      { uid: 'd', item: { chave: 'filme:3', titulo: 'Três', removido: true } }, // apagado do histórico
    ],
    acompanhamentos: [
      { uid: 'c', acompanhando: { 'serie:5': { tipo: 'serie', id: 5, titulo: 'Cinco' }, 'dublador:7': { tipo: 'dublador', id: 7 } } },
      { uid: 'b', acompanhando: { 'serie:5': { tipo: 'serie', id: 5, titulo: 'Cinco' } } },
    ],
    dubladas: new Set(['f9']),
  })
  // [chave, titulo, poster, ano, pessoas, lista, viu, acompanha]
  assert.deepEqual(itens, [
    // empate (2 pessoas, mesmo peso): pelo nome
    ['serie:5', 'Cinco', null, null, 2, 0, 0, 2],
    ['filme:1', 'Um', '/1', '2020', 2, 2, 0, 0],
    ['filme:2', 'Dois', null, null, 2, 1, 1, 0],
    ['filme:3', 'Três', null, null, 1, 0, 1, 0],
  ])
})

test('app: lê a contagem e escreve os sinais', () => {
  const doc = { versao: 1, itens: JSON.stringify([['serie:5', 'Cinco', null, null, 2, 1, 1, 1]]) }
  const [d] = lerDemanda(doc)
  assert.deepEqual({ tipo: d.tipo, id: d.id, pessoas: d.pessoas }, { tipo: 'serie', id: 5, pessoas: 2 })
  assert.equal(sinaisDaDemanda(d), '2 pessoas · 1 na lista · 1 acompanha · 1 viu')
  assert.deepEqual(lerDemanda(null), [])
})
