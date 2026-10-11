import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carimboDeItem, dataDoGrupo, maisRecentes } from '../src/utils/filaContinuar.js'

const dia = (n) => Date.UTC(2026, 0, n)

test('carimbo: o app marcando hoje ganha da data antiga do Trakt', () => {
  assert.equal(carimboDeItem({ ultimaAssistidaEm: dia(1), quando: dia(9) }), dia(9))
  assert.equal(carimboDeItem({ ultimaAssistidaEm: dia(9), quando: dia(1) }), dia(9))
})

test('carimbo: sem data de exibição, vale quando entrou', () => {
  assert.equal(carimboDeItem({ adicionado: dia(3) }), dia(3))
  assert.equal(carimboDeItem({ atualizadoEm: dia(4) }), dia(4))
  assert.equal(carimboDeItem({}), 0)
  assert.equal(carimboDeItem(null), 0)
})

test('grupo: a data é a do episódio mais recente', () => {
  const g = { episodios: [{ quando: dia(2) }, { quando: dia(7) }, { quando: dia(5) }] }
  assert.equal(dataDoGrupo(g), dia(7))
})

test('grupo: a data do histórico conta — senão o corte deixaria de fora quem apareceria no topo', () => {
  const g = { episodios: [{ quando: dia(2) }] }
  assert.equal(dataDoGrupo(g, { quando: dia(10) }), dia(10))
})

test('grupo: parar no meio hoje vale mais que ter terminado um episódio semana passada', () => {
  const g = { episodios: [{ quando: dia(2) }] }
  assert.equal(dataDoGrupo(g, null, { pausadoEm: dia(11) }), dia(11))
})

test('grupo: sem episódio, sem histórico e sem progresso dá zero em vez de -Infinity', () => {
  assert.equal(dataDoGrupo({ episodios: [] }), 0)
  assert.equal(dataDoGrupo(null), 0)
  assert.ok(Number.isFinite(dataDoGrupo({})))
})

test('corte: ficam os mais recentes, na ordem', () => {
  const lista = [{ q: dia(1) }, { q: dia(9) }, { q: dia(5) }, { q: dia(7) }]
  assert.deepEqual(maisRecentes(lista, (x) => x.q, 2).map((x) => x.q), [dia(9), dia(7)])
})

test('corte: empate mantém a ordem de chegada (a faixa não dança entre aberturas)', () => {
  const lista = [{ id: 'a', q: 5 }, { id: 'b', q: 5 }, { id: 'c', q: 5 }]
  assert.deepEqual(maisRecentes(lista, (x) => x.q, 2).map((x) => x.id), ['a', 'b'])
  assert.deepEqual(maisRecentes(lista, (x) => x.q, 2).map((x) => x.id), ['a', 'b'], 'duas vezes igual')
})

test('corte: lista menor que o máximo volta inteira, e nada é descartado por engano', () => {
  const lista = [{ q: 1 }, { q: 2 }]
  assert.equal(maisRecentes(lista, (x) => x.q, 30).length, 2)
  assert.equal(maisRecentes([], (x) => x.q, 30).length, 0)
  assert.equal(maisRecentes(null, (x) => x.q, 30).length, 0)
})

test('corte: data ausente não derruba o item para fora da lista por erro', () => {
  const lista = [{ id: 'sem' }, { id: 'com', q: dia(1) }]
  assert.deepEqual(maisRecentes(lista, (x) => x.q, 2).map((x) => x.id), ['com', 'sem'])
})

test('corte: não mexe na lista original', () => {
  const lista = [{ q: 1 }, { q: 9 }]
  maisRecentes(lista, (x) => x.q, 1)
  assert.deepEqual(lista.map((x) => x.q), [1, 9])
})

test('o corte por fonte não perde ninguém do top geral', () => {
  // os 3 mais recentes do total só podem estar entre os 3 mais recentes de cada fonte
  const series = Array.from({ length: 50 }, (_, i) => ({ fonte: 'serie', q: i }))
  const filmes = Array.from({ length: 50 }, (_, i) => ({ fonte: 'filme', q: i + 0.5 }))
  const MAX = 3
  const porFonte = [...maisRecentes(series, (x) => x.q, MAX), ...maisRecentes(filmes, (x) => x.q, MAX)]
  const topoDoCorte = maisRecentes(porFonte, (x) => x.q, MAX)
  const topoDeTudo = maisRecentes([...series, ...filmes], (x) => x.q, MAX)
  assert.deepEqual(topoDoCorte, topoDeTudo)
})
