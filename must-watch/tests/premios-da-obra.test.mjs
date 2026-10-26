/* Os prêmios da obra pelo Wikidata (utils/premiosDaObra.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscasDaObra, idsParaRotulo, listaDePremios, premiosDaEntidade, rotuloDe } from '@/utils/premiosDaObra'

const snak = (id) => ({ datavalue: { value: { id } } })
const data = (ano) => ({ datavalue: { value: { time: `+${ano}-03-27T00:00:00Z` } } })

test('acha a obra pelo TMDB (filme ou série) e, de reserva, pelo IMDb', () => {
  assert.deepEqual(buscasDaObra({ tipo: 'filme', id: 278, imdb: 'tt0111161' }), ['haswbstatement:P4947=278', 'haswbstatement:P345=tt0111161'])
  assert.deepEqual(buscasDaObra({ tipo: 'serie', id: 1399 }), ['haswbstatement:P4983=1399'])
  assert.deepEqual(buscasDaObra({ tipo: 'filme', id: 'x', imdb: 'N/A' }), [])
})

test('lê vitórias e indicações, com o ano e a cerimônia; ignora as descartadas', () => {
  const ent = {
    claims: {
      P166: [{ mainsnak: snak('Q1'), qualifiers: { P585: [data(1995)] } }, { mainsnak: snak('Q9'), rank: 'deprecated' }],
      P1411: [{ mainsnak: snak('Q2'), qualifiers: { P805: [snak('Q50')] } }],
    },
  }
  const itens = premiosDaEntidade(ent)
  assert.deepEqual(itens, [
    { tipo: 'venceu', premio: 'Q1', ano: 1995, cerimonia: null },
    { tipo: 'indicado', premio: 'Q2', ano: null, cerimonia: 'Q50' },
  ])
  assert.deepEqual(idsParaRotulo(itens), ['Q1', 'Q2', 'Q50'])
  assert.deepEqual(premiosDaEntidade(null), [])
})

test('a lista: sem repetir, a indicação que venceu fica só nas vitórias, mais novas primeiro', () => {
  const itens = [
    { tipo: 'indicado', premio: 'Q1', ano: 1995 },
    { tipo: 'venceu', premio: 'Q1', ano: 1995 },
    { tipo: 'indicado', premio: 'Q2', ano: 1995 },
    { tipo: 'indicado', premio: 'Q2', ano: 1995 },
    { tipo: 'indicado', premio: 'Q3', ano: 2001 },
    { tipo: 'indicado', premio: 'Q4', ano: null, cerimonia: 'Q50' },
    { tipo: 'venceu', premio: 'Q99', ano: 2000 }, // sem nome: sai
  ]
  const nomes = { Q1: 'Oscar de melhor ator', Q2: 'Oscar de melhor filme', Q3: 'Saturn', Q4: 'BAFTA', Q50: '67.ª cerimônia' }
  const { vitorias, indicacoes } = listaDePremios(itens, nomes)
  assert.deepEqual(vitorias.map((p) => [p.nome, p.quando]), [['Oscar de melhor ator', '1995']])
  assert.deepEqual(indicacoes.map((p) => [p.nome, p.quando]), [['Saturn', '2001'], ['Oscar de melhor filme', '1995'], ['BAFTA', '67.ª cerimônia']])
})

test('o nome: português do Brasil ou inglês — o de Portugal nunca', () => {
  assert.equal(rotuloDe({ labels: { en: { value: 'Academy Award' }, pt: { value: 'Óscar' }, 'pt-br': { value: 'Oscar' } } }), 'Oscar')
  assert.equal(rotuloDe({ labels: { en: { value: 'Academy Award' }, pt: { value: 'Óscar' } } }), 'Academy Award')
  assert.equal(rotuloDe(null), '')
})
