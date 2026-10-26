/* "Onde assistir" com links: a resposta da API (functions/streamingLinks.js) e as linhas (utils/opcoesStreaming.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dataCurtaDeSaida, linhasDeStreaming } from '@/utils/opcoesStreaming'

const require = createRequire(import.meta.url)
const { opcoesDoShow, precoDe, dubladoEm } = require('../functions/streamingLinks.js')
const oppenheimer = require('./fixtures/streaming-oppenheimer.json')

test('a resposta real (Oppenheimer): aluguel, canal e compra no Prime, dublado, com preço em reais', () => {
  const opcoes = opcoesDoShow(oppenheimer)
  assert.deepEqual(opcoes.map((o) => [o.servico.id, o.tipo, o.canal?.nome || '', o.preco]), [
    ['prime', 'aluguel', '', 'R$ 9,90'], ['prime', 'canal', 'Universal+', null], ['prime', 'compra', '', 'R$ 29,90'],
  ])
  assert.ok(opcoes.every((o) => o.dublado && o.link.startsWith('https://')))
})

test('preço e dublagem', () => {
  assert.equal(precoDe({ amount: '9.90', currency: 'BRL' }), 'R$ 9,90')
  assert.equal(precoDe({ amount: '0' }), null)
  assert.equal(precoDe(null), null)
  assert.equal(dubladoEm([{ language: 'eng' }, { language: 'por', region: 'BRA' }]), true)
  assert.equal(dubladoEm([{ language: 'por' }]), true)
  assert.equal(dubladoEm([{ language: 'por', region: 'PRT' }]), false) // português de Portugal não conta
  assert.equal(dubladoEm([]), false)
})

test('opção sem link, sem serviço ou de tipo desconhecido fica de fora; a repetida também', () => {
  const show = { streamingOptions: { br: [
    { service: { id: 'netflix', name: 'Netflix' }, type: 'subscription', link: 'https://netflix.com/title/1' },
    { service: { id: 'netflix', name: 'Netflix' }, type: 'subscription', link: 'https://netflix.com/title/1' },
    { service: { id: 'x' }, type: 'subscription', link: 'javascript:alert(1)' },
    { service: { id: 'y' }, type: 'cinema', link: 'https://y' },
    { type: 'free', link: 'https://z' },
  ] } }
  assert.deepEqual(opcoesDoShow(show).map((o) => o.servico.id), ['netflix'])
  assert.deepEqual(opcoesDoShow({}), [])
})

test('linhas: uma por streaming (ou canal), grátis e assinatura primeiro, aluguel e compra juntos', () => {
  const hoje = new Date(2026, 9, 26)
  const linhas = linhasDeStreaming([
    { servico: { id: 'prime', nome: 'Prime Video' }, tipo: 'compra', preco: 'R$ 29,90', link: 'https://p/1' },
    { servico: { id: 'prime', nome: 'Prime Video' }, tipo: 'aluguel', preco: 'R$ 9,90', link: 'https://p/1', dublado: true },
    { servico: { id: 'prime', nome: 'Prime Video' }, canal: { id: 'u', nome: 'Universal+' }, tipo: 'canal', link: 'https://p/1' },
    { servico: { id: 'hbo', nome: 'HBO Max' }, tipo: 'assinatura', link: 'https://h/1', saiEm: '2026-11-20' },
    { servico: { id: 'netflix', nome: 'Netflix' }, tipo: 'assinatura', link: 'https://n/1', saiEm: '2028-01-01' },
  ], hoje)
  assert.deepEqual(linhas.map((l) => [l.chave, l.rotulos.join(' · '), l.dublado, l.saiEm]), [
    ['hbo:', 'Assinatura', false, '2026-11-20'], // sai em 25 dias: avisa
    ['netflix:', 'Assinatura', false, null],     // sai daqui a mais de um ano: não avisa
    ['prime:u', 'Canal no Prime Video', false, null],
    ['prime:', 'Aluguel R$ 9,90 · Compra R$ 29,90', true, null],
  ])
  assert.equal(dataCurtaDeSaida('2026-11-20', hoje), '20/11')
  assert.equal(dataCurtaDeSaida('2027-01-17', hoje), '17/01/2027')
})
