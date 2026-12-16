// Os filtros dos títulos (utils/filtrosDeTitulos.js): hoje o Ano (por década); gênero e classificação entram depois
// como mais um item da lista FILTROS_DE_TITULOS, sem mudar a tela
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FILTROS_DE_TITULOS, decadaDe, rotuloDaDecada, opcoesDosFiltros, passaNosFiltros, quantosEscolhidos } from '@/utils/filtrosDeTitulos'

const t = (chave, ano, tipo = 'filme') => ({ chave, ano, tipo })
const LISTA = [t('a', '2023'), t('b', 2019), t('c', '1994'), t('d', '1999-05-01'), t('e', null), t('f', '1965'), t('g', '2021', 'serie')]

test('a década do ano (aceita número, texto e data) e o rótulo', () => {
  assert.equal(decadaDe('2023'), '2020')
  assert.equal(decadaDe(2019), '2010')
  assert.equal(decadaDe('1999-05-01'), '1990')
  assert.equal(decadaDe('1965'), 'antes-1970')
  assert.equal(decadaDe(null), 'sem-ano')
  assert.equal(decadaDe('abc'), 'sem-ano')
  assert.equal(rotuloDaDecada('2020'), 'Anos 2020')
  assert.equal(rotuloDaDecada('2000'), 'Anos 2000')
  assert.equal(rotuloDaDecada('1990'), 'Anos 90')
  assert.equal(rotuloDaDecada('antes-1970'), 'Antes de 1970')
  assert.equal(rotuloDaDecada('sem-ano'), 'Sem ano')
})

test('as opções: só os filtros com 2+ opções, da mais recente para a mais antiga, com quantos títulos cada', () => {
  const opcoes = opcoesDosFiltros(LISTA, {})
  assert.deepEqual(opcoes.map((f) => f.id), ['decada'])
  assert.deepEqual(opcoes[0].opcoes.map((o) => [o.valor, o.total]), [['2020', 2], ['2010', 1], ['1990', 2], ['antes-1970', 1], ['sem-ano', 1]])
  // uma lista toda da mesma década: o filtro não aparece
  assert.deepEqual(opcoesDosFiltros([t('a', '2023'), t('b', '2021')], {}), [])
})

test('passar nos filtros: várias décadas no mesmo filtro (ou), nada escolhido = passa', () => {
  assert.equal(passaNosFiltros(LISTA[0], {}), true)
  assert.equal(passaNosFiltros(LISTA[0], { decada: ['2020'] }), true)
  assert.equal(passaNosFiltros(LISTA[2], { decada: ['2020'] }), false)
  assert.equal(passaNosFiltros(LISTA[2], { decada: ['2020', '1990'] }), true)
  assert.equal(LISTA.filter((x) => passaNosFiltros(x, { decada: ['1990', 'sem-ano'] })).length, 3)
  assert.equal(quantosEscolhidos({ decada: ['1990', 'sem-ano'] }), 2)
  assert.equal(quantosEscolhidos({}), 0)
})

test('a lista de filtros é extensível: cada um diz o id, o rótulo, o valor do título e o rótulo da opção', () => {
  for (const f of FILTROS_DE_TITULOS) {
    assert.equal(typeof f.id, 'string')
    assert.equal(typeof f.rotulo, 'string')
    assert.equal(typeof f.valorDe, 'function')
    assert.equal(typeof f.rotuloDe, 'function')
  }
})
