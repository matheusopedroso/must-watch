/* Descobrir: linhas do dia, rótulo, streamings da semana e "só um streaming" (utils/descobrir.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  NOME_LOJA, diaAnterior, itensDasLinhas, linhasDeLojas, linhasDoDia, nomeBase, rotuloDia, servicosDosDias, soDoServico, soEmLoja,
} from '@/utils/descobrir'
import { chaveDoDia as dataLocal } from '@/utils/datas'

const prov = ({ assinatura = [], gratis = [], anuncios = [], aluguel = [], compra = [] } = {}) => ({ assinatura, gratis, anuncios, aluguel, compra })
const s = (id, nome, logo = `/${id}.png`) => ({ id, nome, logo })
const NETFLIX = s(8, 'Netflix')
const NETFLIX_ADS = s(1796, 'Netflix Standard with Ads')
const MAX = s(1899, 'Max')
const MAX_CANAL = s(1825, 'Max Amazon Channel')
const APPLE = s(2, 'Apple TV')

test('nomeBase: junta variações do mesmo serviço', () => {
  assert.equal(nomeBase('Netflix Standard with Ads'), 'Netflix')
  assert.equal(nomeBase('Netflix basic with Ads'), 'Netflix')
  assert.equal(nomeBase('Max Amazon Channel'), 'Max')
  assert.equal(nomeBase('Globoplay'), 'Globoplay')
})

test('datas: dia local, dia anterior ao meio-dia, rótulo', () => {
  const hoje = new Date(2026, 9, 12, 23, 30)
  assert.equal(dataLocal(new Date(2026, 0, 5)), '2026-01-05')
  assert.equal(dataLocal(diaAnterior(1, hoje)), '2026-10-11')
  assert.equal(diaAnterior(0, hoje).getHours(), 12)
  assert.equal(rotuloDia(diaAnterior(0, hoje), hoje), 'Hoje')
  assert.equal(rotuloDia(diaAnterior(1, hoje), hoje), 'Ontem')
  assert.match(rotuloDia(diaAnterior(3, hoje), hoje), /^Sexta-feira, 9 de out$/)
})

test('soEmLoja: só aluguel/compra', () => {
  assert.equal(soEmLoja(prov({ aluguel: [APPLE] })), true)
  assert.equal(soEmLoja(prov({ aluguel: [APPLE], assinatura: [NETFLIX] })), false)
  assert.equal(soEmLoja(prov()), false)
  assert.equal(soEmLoja(null), false)
})

test('linhasDoDia: uma por serviço (variações juntas), loja no fim, mais títulos primeiro', () => {
  const a = { chave: 'a', provedores: prov({ assinatura: [NETFLIX, NETFLIX_ADS] }) }
  const b = { chave: 'b', provedores: prov({ assinatura: [MAX_CANAL], anuncios: [NETFLIX_ADS] }) }
  const c = { chave: 'c', provedores: prov({ assinatura: [MAX] }) }
  const d = { chave: 'd', provedores: prov({ compra: [APPLE] }) }
  const e = { chave: 'e', provedores: null }
  const linhas = linhasDoDia([a, b, c, d, e])
  assert.deepEqual(linhas.map((l) => [l.nome, l.itens.map((m) => m.chave)]), [
    ['Netflix', ['a', 'b']], ['Max', ['b', 'c']], [NOME_LOJA, ['d']],
  ])
})

test('linhasDoDia com "Meus streamings": só os meus, marcados, sem a linha da loja', () => {
  const a = { chave: 'a', provedores: prov({ assinatura: [NETFLIX] }) }
  const b = { chave: 'b', provedores: prov({ assinatura: [MAX] }) }
  const c = { chave: 'c', provedores: prov({ compra: [APPLE] }) }
  const linhas = linhasDoDia([a, b, b, c], { meus: [1899] })
  assert.deepEqual(linhas.map((l) => [l.nome, l.meu, l.itens.length]), [['Max', true, 2]])
})

test('linhasDeLojas (VOD): uma por loja, sem repetir o título na mesma loja', () => {
  const a = { chave: 'a', lojas: prov({ aluguel: [APPLE, s(3, 'Google Play Movies')], compra: [APPLE] }) }
  const b = { chave: 'b', lojas: prov({ compra: [s(10, 'Amazon Video')] }) }
  const c = { chave: 'c', lojas: null }
  const linhas = linhasDeLojas([a, b, c])
  assert.deepEqual(linhas.map((l) => [l.nome, l.itens.length]), [['Apple TV', 1], ['Google Play Movies', 1], ['Amazon Video', 1]])
  assert.deepEqual(linhasDoDia([a], { vod: true }).map((l) => l.nome), ['Apple TV', 'Google Play Movies'])
})

const dias = [
  { chave: 'd1', estado: 'pronto', linhas: [
    { nome: 'Netflix', logo: '/n.png', meu: false, itens: [1, 2, 3] },
    { nome: 'Max', logo: '/m.png', meu: true, itens: [4] },
  ] },
  { chave: 'd2', estado: 'pronto', linhas: [
    { nome: 'Netflix', logo: null, meu: false, itens: [5] },
    { nome: 'Globoplay', logo: '/g.png', meu: false, itens: [6] },
  ] },
  { chave: 'd3', estado: 'pendente', linhas: [] },
]

test('servicosDosDias: soma do período, os meus primeiro, depois quem tem mais', () => {
  assert.deepEqual(servicosDosDias(dias), [
    { nome: 'Max', logo: '/m.png', total: 1, meu: true },
    { nome: 'Netflix', logo: '/n.png', total: 4, meu: false },
    { nome: 'Globoplay', logo: '/g.png', total: 1, meu: false },
  ])
  assert.deepEqual(servicosDosDias([]), [])
})

test('soDoServico: só a linha escolhida; sem escolha, tudo igual', () => {
  assert.equal(soDoServico(dias, ''), dias)
  const so = soDoServico(dias, 'Globoplay')
  assert.deepEqual(so.map((d) => d.linhas.map((l) => l.nome)), [[], ['Globoplay'], []])
  assert.equal(so[2].estado, 'pendente')
  assert.equal(dias[0].linhas.length, 2) // não mexe no original
})

test('itensDasLinhas: junta as linhas sem repetir e põe os mais populares na frente', () => {
  const a = { chave: 'filme-1', popularidade: 10 }
  const b = { chave: 'serie-2', popularidade: 50 }
  const c = { chave: 'filme-3', popularidade: 30 }
  const linhas = [
    { nome: 'Netflix', itens: [a, b] },
    { nome: 'Max', itens: [b, c] },
  ]
  assert.deepEqual(itensDasLinhas(linhas).map((m) => m.chave), ['serie-2', 'filme-3', 'filme-1'])
  assert.deepEqual(itensDasLinhas([]), [])
  assert.deepEqual(itensDasLinhas(undefined), [])
})
