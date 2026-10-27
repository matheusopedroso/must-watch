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
  assert.deepEqual(itens['filme:947105'], [{ s: 'Netflix', i: 'netflix', d: '2026-10-27' }])
  assert.deepEqual(itens['serie:138562'], [{ s: 'HBO Max', i: 'hbo', d: '2026-10-28' }])
  assert.deepEqual(itens['filme:558'], [{ s: 'Prime Video', i: 'prime', d: '2026-10-28' }])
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

/* ── chegadas ("Chegou no streaming") ─────────────────────────────────────── */
import { avisosDeChegada } from '@/utils/saindoDoStreaming'
const { diaDe, juntarChegadas, podarChegadas } = require('../functions/saindoDoStreaming.js')

test('chegada: o dia em que entrou (sem o segundo a menos das saídas), o mais recente por serviço', () => {
  assert.equal(diaDe(1793242800), '2026-10-29')
  const itens = juntarChegadas({}, {
    shows: { a: { tmdbId: 'movie/5955' } },
    changes: [
      { changeType: 'new', itemType: 'show', showId: 'a', service: { name: 'HBO Max' }, streamingOptionType: 'subscription', timestamp: 1793156399 },
      { changeType: 'new', itemType: 'show', showId: 'a', service: { name: 'HBO Max' }, streamingOptionType: 'subscription', timestamp: 1793242800 },
      { changeType: 'expiring', itemType: 'show', showId: 'a', service: { name: 'Netflix' }, streamingOptionType: 'subscription', timestamp: 1793242800 },
      { changeType: 'new', itemType: 'show', showId: 'a', service: { name: 'Apple TV' }, streamingOptionType: 'buy', timestamp: 1793242800 },
    ],
  })
  assert.deepEqual(itens['filme:5955'], [{ s: 'HBO Max', d: '2026-10-29' }])
})

test('as chegadas guardadas ficam só 7 dias', () => {
  const agora = new Date('2026-10-27T12:00:00-03:00').getTime()
  const podadas = podarChegadas({ 'filme:1': [{ s: 'Netflix', d: '2026-10-19' }, { s: 'Prime Video', d: '2026-10-20' }], 'filme:2': [{ s: 'Netflix', d: '2026-10-10' }] }, agora)
  assert.deepEqual(podadas, { 'filme:1': [{ s: 'Prime Video', d: '2026-10-20' }] })
})

test('aviso de chegada: só os guardados, dos últimos 7 dias, com os serviços do dia mais recente', () => {
  const chegadas = {
    'filme:1': [{ s: 'Netflix', d: '2026-10-25' }, { s: 'Prime Video', d: '2026-10-27' }],
    'serie:2': [{ s: 'HBO Max', d: '2026-10-15' }], // faz mais de 7 dias
    'filme:9': [{ s: 'Netflix', d: '2026-10-27' }], // ninguém guardou
  }
  const guardados = [{ chave: 'filme:1', titulo: 'A', poster: '/a.jpg' }, { chave: 'serie:2', titulo: 'B' }]
  const avisos = avisosDeChegada(chegadas, guardados, HOJE)
  assert.deepEqual(avisos.map((a) => [a.chave, a.dias, a.rotulo, a.imagem]), [['chegou:filme:1:2026-10-27', 0, 'Chegou ao catálogo: Prime Video', '/a.jpg']])
  assert.equal(destinoDoAviso(avisos[0]), null)
  assert.equal(quandoSaiu(0, 'chegou'), 'Entrou hoje')
  assert.equal(AVISOS_PADRAO.chegou, true)
  assert.equal(gerarAvisos({ chegadas: avisos, agora: HOJE, tipos: { ...AVISOS_PADRAO, chegou: false } }).length, 0)
  assert.deepEqual(avisosDeChegada(null, guardados, HOJE), [])
})

/* ── último dia no celular (push) ──────────────────────────────────────────── */
import { listaParaPush } from '@/utils/saindoDoStreaming'
const { saidasDeHoje, mensagemDeSaidas, linkDeSaidas, hojeEmSp } = require('../functions/notificacoes.js')

test('a lista do aparelho para o servidor: enxuta, com o serviço do último dia', () => {
  const saindo = saidasDosGuardados(INDICE, [{ chave: 'serie:2', titulo: 'B', poster: '/b.jpg' }, { chave: 'filme:1', titulo: 'A' }], HOJE)
  assert.deepEqual(listaParaPush(saindo), [
    { c: 'filme:1', t: 'A', d: '2026-10-27', s: 'Netflix', p: null },
    { c: 'serie:2', t: 'B', d: '2026-10-30', s: 'HBO Max', p: '/b.jpg' },
  ])
})

test('a rotina: só o que sai hoje, de quem não desligou; um aviso por pessoa', () => {
  const doc = (id, dados) => ({ id, data: () => dados })
  const hoje = '2026-10-27'
  const docs = [
    doc('u1', { saindo: [{ c: 'filme:1', t: 'A', d: hoje, s: 'Netflix' }, { c: 'serie:2', t: 'B', d: '2026-10-30', s: 'HBO Max' }] }),
    doc('u2', { tipos: { saindo: false }, saindo: [{ c: 'filme:1', t: 'A', d: hoje, s: 'Netflix' }] }),
    doc('u3', { ativo: false, saindo: [{ c: 'filme:1', t: 'A', d: hoje, s: 'Netflix' }] }),
    doc('u4', { series: [] }),
  ]
  const porUid = saidasDeHoje(docs, hoje)
  assert.deepEqual([...porUid.keys()], ['u1'])
  const lista = porUid.get('u1')
  assert.deepEqual(mensagemDeSaidas(lista), { titulo: 'A', corpo: 'Último dia no catálogo: Netflix' })
  assert.equal(linkDeSaidas(lista), '/titulo/filme/1')
  const varios = [{ c: 'filme:1', t: 'A' }, { c: 'filme:2', t: 'B' }, { c: 'filme:3', t: 'C' }]
  assert.deepEqual(mensagemDeSaidas(varios), { titulo: 'Último dia no streaming', corpo: '3 títulos das suas listas saem hoje: A, B e mais 1' })
  assert.equal(linkDeSaidas(varios), '/')
  assert.equal(hojeEmSp(new Date('2026-10-28T02:00:00Z').getTime()), '2026-10-27', '23h em Brasília ainda é o mesmo dia')
})

/* ── só nos "Meus streamings" ───────────────────────────────────────────────── */
import { PROVEDORES_TMDB, soNosMeusStreamings } from '@/utils/saindoDoStreaming'

test('só os serviços da pessoa; sem nenhum marcado, tudo; serviço desconhecido ou índice antigo fica', () => {
  const mapa = {
    'filme:1': [{ s: 'Netflix', i: 'netflix', d: '2026-10-27' }, { s: 'HBO Max', i: 'hbo', d: '2026-10-28' }],
    'filme:2': [{ s: 'HBO Max', i: 'hbo', d: '2026-10-28' }],
    'filme:3': [{ s: 'Zee5', i: 'zee5', d: '2026-10-28' }],
    'filme:4': [{ s: 'Netflix', d: '2026-10-28' }], // sem `i` (gravado antes)
  }
  assert.equal(soNosMeusStreamings(mapa, []), mapa)
  assert.deepEqual(Object.keys(soNosMeusStreamings(mapa, [1796])), ['filme:1', 'filme:3', 'filme:4'], 'Netflix com anúncios também é a Netflix')
  assert.deepEqual(soNosMeusStreamings(mapa, [8])['filme:1'], [{ s: 'Netflix', i: 'netflix', d: '2026-10-27' }])
  assert.equal(soNosMeusStreamings(null, [8]), null)
  assert.ok(PROVEDORES_TMDB.hbo.includes(1899))
})

/* ── selo nos cartões das suas listas ─────────────────────────────────────── */
import { JANELA_SELO_LISTA, seloNaLista } from '@/utils/saindoDoStreaming'

test('selo da lista: só nos próximos 7 dias, com o serviço do dia mais próximo', () => {
  assert.equal(JANELA_SELO_LISTA, 7)
  assert.deepEqual(seloNaLista(INDICE, 'filme:1', HOJE), { texto: 'Último dia', info: 'Netflix' })
  assert.deepEqual(seloNaLista(INDICE, 'serie:2', HOJE), { texto: 'Até sexta', info: 'HBO Max' })
  assert.equal(seloNaLista({ 'filme:5': [{ s: 'Netflix', d: '2026-11-14' }] }, 'filme:5', HOJE), null, 'longe demais')
  assert.equal(seloNaLista(INDICE, 'filme:3', HOJE), null, 'já saiu')
  assert.equal(seloNaLista(null, 'filme:1', HOJE), null)
})
