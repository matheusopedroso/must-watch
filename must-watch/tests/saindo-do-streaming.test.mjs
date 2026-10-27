/* "Saindo do streaming": a rotina do servidor (functions/saindoDoStreaming.js) e o cruzamento no aparelho (utils/saindoDoStreaming.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { guardadosSemRepetir, infoDaSaida, saidasDosGuardados, seloDaSaida } from '@/utils/saindoDoStreaming'

const require = createRequire(import.meta.url)
const { catalogosDoPais, chaveDoShow, juntarSaidas, ultimoDia } = require('../functions/saindoDoStreaming.js')
const { sobraDa } = require('../functions/streamingApi.js')
const pagina = require('./fixtures/sa-changes-expiring-br.json')

test('os catálogos do Brasil: só assinatura e grátis (aluguel, compra e canais ficam de fora)', () => {
  const pais = { services: [
    { id: 'netflix', streamingOptionTypes: { subscription: true } },
    { id: 'prime', streamingOptionTypes: { addon: true, buy: true, rent: true, free: true, subscription: true } },
    { id: 'plutotv', streamingOptionTypes: { free: true } },
  ] }
  assert.deepEqual(catalogosDoPais(pais), ['netflix.subscription', 'prime.subscription', 'prime.free', 'plutotv.free'])
  assert.deepEqual(catalogosDoPais(null), [])
})

test('o último dia, no horário de Brasília: Netflix (23:59:59) e Prime (00:00 do dia seguinte) dão o mesmo dia', () => {
  assert.equal(ultimoDia(1793242799), '2026-10-28')
  assert.equal(ultimoDia(1793242800), '2026-10-28')
  assert.equal(ultimoDia(undefined), null)
})

test('a chave do app a partir do tmdbId', () => {
  assert.equal(chaveDoShow({ tmdbId: 'movie/558' }), 'filme:558')
  assert.equal(chaveDoShow({ tmdbId: 'tv/74802' }), 'serie:74802')
  assert.equal(chaveDoShow({ tmdbId: '' }), null)
  assert.equal(chaveDoShow({ tmdbId: 'person/1' }), null)
})

test('a página real (Brasil, 27/10): cada título com o serviço e o último dia', () => {
  const itens = juntarSaidas({}, pagina)
  assert.equal(Object.keys(itens).length, 8)
  assert.deepEqual(itens['filme:947105'], [{ s: 'Netflix', d: '2026-10-27' }])
  assert.deepEqual(itens['serie:138562'], [{ s: 'HBO Max', d: '2026-10-28' }])
  assert.deepEqual(itens['filme:558'], [{ s: 'Prime Video', d: '2026-10-28' }])
})

test('o mesmo serviço duas vezes fica com o dia mais próximo; outro serviço soma; aluguel e temporada não contam', () => {
  const itens = juntarSaidas({}, {
    shows: { a: { tmdbId: 'movie/1' } },
    changes: [
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Prime Video' }, streamingOptionType: 'free', timestamp: 1793329199 },
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Prime Video' }, streamingOptionType: 'subscription', timestamp: 1793242799 },
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Netflix' }, streamingOptionType: 'subscription', timestamp: 1793156399 },
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Apple TV' }, streamingOptionType: 'rent', timestamp: 1793156399 },
      { changeType: 'expiring', itemType: 'season', showId: 'a', service: { name: 'Max' }, streamingOptionType: 'subscription', timestamp: 1793156399 },
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Mubi' }, streamingOptionType: 'subscription' }, // sem data
    ],
  })
  assert.deepEqual(itens['filme:1'], [{ s: 'Netflix', d: '2026-10-27' }, { s: 'Prime Video', d: '2026-10-28' }])
})

test('a cota: cabeçalho que não veio não é zero (não pode travar o "Onde assistir")', () => {
  const resposta = (valor) => ({ headers: { get: () => valor } })
  assert.equal(sobraDa(resposta('757')), 757)
  assert.equal(sobraDa(resposta('0')), 0)
  assert.equal(sobraDa(resposta(null)), null)
  assert.equal(sobraDa(resposta('')), null)
})

/* ── no aparelho ─────────────────────────────────────────────────────────── */

const HOJE = new Date('2026-10-27T10:00:00').getTime()
const INDICE = {
  'filme:1': [{ s: 'Netflix', d: '2026-10-27' }],
  'serie:2': [{ s: 'HBO Max', d: '2026-10-30' }, { s: 'Prime Video', d: '2026-11-14' }],
  'filme:3': [{ s: 'Netflix', d: '2026-10-20' }], // já saiu (o índice é de segunda)
  'filme:9': [{ s: 'Netflix', d: '2026-10-28' }], // ninguém guardou
}

test('guardados sem repetir: o Quero ver vem antes das listas', () => {
  const quero = [{ chave: 'filme:1', titulo: 'A', origem: 'quero' }]
  const lista = [{ chave: 'filme:1', titulo: 'A', origem: 'lista' }, { tipo: 'serie', id: 2, titulo: 'B' }]
  const todos = guardadosSemRepetir(quero, lista)
  assert.deepEqual(todos.map((m) => m.origem || m.titulo), ['quero', 'B'])
})

test('cruza com o que a pessoa guardou, do que sai primeiro para o que sai depois', () => {
  const guardados = [{ chave: 'serie:2', titulo: 'B' }, { chave: 'filme:3', titulo: 'C' }, { chave: 'filme:1', titulo: 'A' }, { chave: 'filme:4', titulo: 'D' }]
  const saindo = saidasDosGuardados(INDICE, guardados, HOJE)
  assert.deepEqual(saindo.map((m) => [m.chave, m.ultimoDia, m.dias]), [['filme:1', '2026-10-27', 0], ['serie:2', '2026-10-30', 3]])
  assert.equal(saindo[1].titulo, 'B', 'o item da lista vem inteiro (pôster, cena…)')
  assert.deepEqual(saidasDosGuardados(null, guardados, HOJE), [])
})

test('o selo e a linha do cartão', () => {
  assert.equal(seloDaSaida(0, '2026-10-27'), 'Último dia')
  assert.equal(seloDaSaida(1, '2026-10-28'), 'Até amanhã')
  assert.equal(seloDaSaida(3, '2026-10-30'), 'Até sexta')
  assert.equal(seloDaSaida(18, '2026-11-14'), 'Até 14/11')
  assert.equal(infoDaSaida([{ s: 'HBO Max' }, { s: 'Prime Video' }]), 'HBO Max · Prime Video')
})

/* ── aviso (sininho e Ajustes → Avisos) ─────────────────────────────────── */
import { AVISOS_PADRAO, TIPOS_AVISO, destinoDoAviso, gerarAvisos, quandoSaiu } from '@/utils/avisos'
import { JANELA_AVISO_SAINDO, avisosDeSaida } from '@/utils/saindoDoStreaming'

test('vira aviso só nos últimos dias; a chave leva o dia (data nova = aviso novo)', () => {
  const guardados = [{ chave: 'filme:1', titulo: 'A', poster: '/a.jpg', fundo: '/a-cena.jpg' }, { chave: 'serie:2', titulo: 'B', poster: '/b.jpg' }]
  const saindo = saidasDosGuardados({ ...INDICE, 'serie:2': [{ s: 'HBO Max', d: '2026-11-14' }] }, guardados, HOJE)
  const avisos = avisosDeSaida(saindo)
  assert.equal(JANELA_AVISO_SAINDO, 3)
  assert.deepEqual(avisos.map((a) => [a.chave, a.dias, a.rotulo, a.imagem]), [['saindo:filme:1:2026-10-27', 0, 'Sai do catálogo: Netflix', '/a-cena.jpg']])
  assert.equal(destinoDoAviso(avisos[0]), null, 'abre a página do título')
})

test('na lista de avisos: ligado por padrão, desliga em Ajustes e entra pela urgência', () => {
  assert.ok(TIPOS_AVISO.some((t) => t.id === 'saindo'))
  assert.equal(AVISOS_PADRAO.saindo, true)
  const ultimoDia = { chave: 'saindo:filme:1:2026-10-27', tipo: 'saindo', titulo: 'A', dias: 0 }
  const emTres = { chave: 'saindo:filme:2:2026-10-30', tipo: 'saindo', titulo: 'B', dias: 3 }
  const ontem = { chave: 'dublada:filme:3', tipo: 'dublada', titulo: 'C', dias: -1 }
  const lista = gerarAvisos({ saindo: [emTres, ultimoDia], dubladas: [ontem], agora: HOJE })
  assert.deepEqual(lista.map((a) => a.titulo), ['A', 'C', 'B'])
  assert.equal(gerarAvisos({ saindo: [ultimoDia], tipos: { ...AVISOS_PADRAO, saindo: false } }).length, 0)
  assert.deepEqual([quandoSaiu(0, 'saindo'), quandoSaiu(1, 'saindo'), quandoSaiu(3, 'saindo')], ['Último dia', 'Sai amanhã', 'Sai em 3 dias'])
})
