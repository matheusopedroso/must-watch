import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosDaColecao } from '@/utils/cartaoColecao'
import { temCartaoLista } from '@/utils/cartaoLista'

const itens = [
  { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'A', poster: '/a.jpg', fundo: '/fa.jpg' },
  { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'B', poster: null },
  { chave: 'filme:3', tipo: 'filme', id: 3, titulo: 'C', poster: '/c.jpg' },
]
const resumo = { total: 3, lancados: 2, vistos: 1, periodo: { inicio: 2001, fim: 2011 }, mediaTmdb: 7.45 }

test('cartão da franquia: rótulo, linha com período e média por extenso, progresso do que estreou', () => {
  const d = dadosDaColecao({ tipo: 'franquia', nome: ' Harry Potter ', itens, numerada: true, resumo, perfil: { nome: 'Ana' }, cor: '#fff' })
  assert.equal(d.sobre, 'FRANQUIA')
  assert.equal(d.nome, 'Harry Potter')
  assert.equal(d.linha, '3 filmes · 2001 – 2011 · nota média 7,5')
  assert.deepEqual(d.progresso, { vistos: 1, total: 2, pct: 50, texto: 'Já vi 1 de 2' })
  assert.equal(d.cena, '/fa.jpg')
  // numerada: a posição na coleção, mesmo pulando quem não tem pôster
  assert.deepEqual(d.posteres, [{ poster: '/a.jpg', posicao: 1 }, { poster: '/c.jpg', posicao: 3 }])
  assert.equal(d.pessoa, 'Ana')
  assert.ok(temCartaoLista(d))
})

test('cartão da coleção: tema sem número, cena da capa, sem progresso quando não viu nada', () => {
  const mistos = [...itens, { chave: 'serie:9', tipo: 'serie', id: 9, titulo: 'S', poster: '/s.jpg' }]
  const d = dadosDaColecao({ tipo: 'tema', nome: 'Terror', itens: mistos, fundo: '/capa.jpg', resumo: { total: 4, lancados: 4, vistos: 4 } })
  assert.equal(d.sobre, 'COLEÇÃO')
  assert.equal(d.linha, '4 títulos')
  assert.equal(d.cena, '/capa.jpg')
  assert.equal(d.progresso.texto, 'Já vi todos')
  assert.ok(d.posteres.every((p) => p.posicao === null))
  assert.equal(dadosDaColecao({ tipo: 'tema', nome: 'X', itens: [], resumo }), null)
  assert.equal(dadosDaColecao({ nome: 'X', itens, resumo: { total: 3 } }).progresso, null)
})
