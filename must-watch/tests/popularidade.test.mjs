import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SEM_POSICAO, melhorPosicao, ordenarPorPopularidade, posicaoDe, rankingDosPopulares } from '@/utils/popularidade'

const ranking = rankingDosPopulares({ titulos: [['s', 1399, 'Game of Thrones'], ['f', 603, 'Matrix'], ['s', 4608, 'Um Maluco na TV'], ['f', 603, 'repetido']] })

test('ranking: a posição na lista, por chave longa; o repetido fica com a primeira', () => {
  assert.equal(posicaoDe(ranking, 'serie:1399'), 0)
  assert.equal(posicaoDe(ranking, 'filme:603'), 1)
  assert.equal(posicaoDe(ranking, 'filme:999'), SEM_POSICAO)
  assert.equal(rankingDosPopulares(null).size, 0)
})

test('ordenar: o mais popular primeiro; fora da lista depois, na ordem de antes', () => {
  const lista = [{ id: 'a', chave: 'filme:999' }, { id: 'b', chave: 'serie:4608' }, { id: 'c', chave: 'filme:888' }, { id: 'd', chave: 'serie:1399' }]
  assert.deepEqual(ordenarPorPopularidade(lista, ranking).map((o) => o.id), ['d', 'b', 'a', 'c'])
  assert.deepEqual(ordenarPorPopularidade(lista, new Map()).map((o) => o.id), ['a', 'b', 'c', 'd'], 'sem ranking, como estava')
})

test('várias chaves (o personagem em várias obras): vale a mais popular', () => {
  assert.equal(melhorPosicao(ranking, ['filme:999', 'serie:4608']), 2)
  const lista = [{ id: 'x', obras: ['filme:603'] }, { id: 'y', obras: ['filme:1', 'serie:1399'] }]
  assert.deepEqual(ordenarPorPopularidade(lista, ranking, (o) => o.obras).map((o) => o.id), ['y', 'x'])
})

test('faixas: 300 primeiros, até o 1.500º, o resto da lista, fora dela', async () => {
  const { faixaDe } = await import('@/utils/popularidade')
  assert.deepEqual([0, 299, 300, 1499, 1500, 4999, SEM_POSICAO].map(faixaDe), [0, 0, 1, 1, 2, 2, 3])
})

test('por faixa: dentro da mesma faixa, a ordem de antes vale (o protagonista com rosto antes do coadjuvante da série longa)', () => {
  const r = rankingDosPopulares({ titulos: Array.from({ length: 400 }, (_, i) => ['f', i + 1, `T${i}`]) })
  const lista = [{ id: 'buzz', chave: 'filme:120' }, { id: 'gordon', chave: 'filme:2' }, { id: 'obscuro', chave: 'filme:9999' }, { id: 'meio', chave: 'filme:350' }]
  assert.deepEqual(ordenarPorPopularidade(lista, r, (o) => o.chave, { porFaixa: true }).map((o) => o.id), ['buzz', 'gordon', 'meio', 'obscuro'])
  assert.deepEqual(ordenarPorPopularidade(lista, r).map((o) => o.id), ['gordon', 'buzz', 'meio', 'obscuro'], 'sem faixa: a posição exata')
})
