/*
 * Os maiores lançamentos nos cinemas no topo do banner da Início (utils/lancamentos.js):
 * os em cartaz no Brasil (TMDB now_playing, region=BR), recentes, com imagem, pela popularidade.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { maioresLancamentos, comLancamentosNoTopo, LANCAMENTOS_NO_BANNER } from '@/utils/lancamentos'

const hoje = new Date('2026-12-27T12:00:00-03:00').getTime()
const f = (id, popularidade, lancamento, extra = {}) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `F${id}`, poster: '/p.jpg', fundo: '/f.jpg', popularidade, lancamento, adulto: false, ...extra })

test('maioresLancamentos: os 3 mais populares lançados nos últimos 45 dias, com pôster e fundo', () => {
  const lista = [
    f(1, 50, '2026-12-25'), f(2, 900, '2026-12-17'), f(3, 300, '2026-11-20'), f(4, 700, '2026-12-01'),
    f(5, 999, '2025-06-01'), // relançamento antigo
    f(6, 800, '2027-01-08'), // ainda não estreou
    f(7, 600, '2026-12-10', { fundo: null }), // sem imagem de fundo: o banner fica feio
    f(8, 650, '2026-12-11', { adulto: true }),
  ]
  const r = maioresLancamentos(lista, { hoje })
  assert.equal(LANCAMENTOS_NO_BANNER, 3)
  assert.deepEqual(r.map((m) => m.id), [2, 4, 3])
  assert.ok(r.every((m) => m.emCartaz === true))
})

test('maioresLancamentos: o "Já vi" fica de fora; lista vazia ou quebrada não quebra', () => {
  const lista = [f(2, 900, '2026-12-17'), f(4, 700, '2026-12-01')]
  assert.deepEqual(maioresLancamentos(lista, { hoje, evitar: new Set(['filme:2']) }).map((m) => m.id), [4])
  assert.deepEqual(maioresLancamentos(null, { hoje }), [])
  assert.deepEqual(maioresLancamentos([{ id: 1 }], { hoje }), [])
})

test('comLancamentosNoTopo: os lançamentos primeiro, sem repetir, e o total igual', () => {
  const sugestoes = [f(10, 1, '2000-01-01'), f(2, 1, '2000-01-01'), f(11, 1, '2000-01-01'), f(12, 1, '2000-01-01')]
  const topo = [{ ...f(2, 900, '2026-12-17'), emCartaz: true }]
  const r = comLancamentosNoTopo(sugestoes, topo, 4)
  assert.deepEqual(r.map((m) => m.id), [2, 10, 11, 12])
  assert.equal(r[0].emCartaz, true)
  assert.deepEqual(comLancamentosNoTopo(sugestoes, [], 4).map((m) => m.id), [10, 2, 11, 12])
})
