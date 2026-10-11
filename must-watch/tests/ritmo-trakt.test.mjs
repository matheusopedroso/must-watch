import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esperaDoPlano, podeSincronizar, precisaRelerPlayback, proximaApos } from '@/utils/ritmoTrakt'

const AGORA = 1_800_000_000_000
const MIN = 60 * 1000
const minimo = 5 * MIN

test('nada atrapalhando: sincroniza', () => {
  assert.equal(podeSincronizar({ agora: AGORA, minimo }), true)
})

test('o plano manda: não chama antes da hora que o servidor disse', () => {
  const base = { agora: AGORA, proximaPermitida: AGORA + 30 * MIN, minimo }
  assert.equal(podeSincronizar(base), false)
  assert.equal(podeSincronizar({ ...base, agora: AGORA + 30 * MIN }), true, 'na hora exata, vai')
})

test('o botão "Sincronizar agora" passa por cima de tudo', () => {
  assert.equal(podeSincronizar({
    forcar: true, agora: AGORA, proximaPermitida: AGORA + 60 * MIN, pausadoAte: AGORA + 60 * MIN, ultima: AGORA, minimo,
  }), true)
})

test('Trakt fora do ar: espera a pausa longa', () => {
  assert.equal(podeSincronizar({ agora: AGORA, pausadoAte: AGORA + 10 * MIN, minimo }), false)
})

test('o mínimo de sempre vale antes de o servidor dizer o dele', () => {
  assert.equal(podeSincronizar({ agora: AGORA, ultima: AGORA - 2 * MIN, minimo }), false)
  assert.equal(podeSincronizar({ agora: AGORA, ultima: AGORA - 6 * MIN, minimo }), true)
  assert.equal(podeSincronizar({ agora: AGORA, ultima: 0, minimo }), true, 'nunca sincronizou')
})

test('plano de 60 minutos: uma chamada por hora, não doze', () => {
  // era isto que acontecia antes: a cada volta ao app, passados 5 minutos, chamava e ouvia "não"
  const proxima = proximaApos(AGORA, 60)
  const tentativas = Array.from({ length: 11 }, (_, i) => AGORA + (i + 1) * 5 * MIN)
  const aceitas = tentativas.filter((t) => podeSincronizar({
    agora: t, proximaPermitida: proxima, ultima: AGORA, minimo,
  }))
  assert.equal(aceitas.length, 0, 'nenhuma volta ao app dentro da hora vira chamada')
  assert.equal(podeSincronizar({ agora: proxima, proximaPermitida: proxima, ultima: AGORA, minimo }), true)
})

test('plano de 5 minutos: o intervalo curto não é estragado pelo mínimo do app', () => {
  const proxima = proximaApos(AGORA, 5)
  assert.equal(proxima, AGORA + 5 * MIN)
  assert.equal(podeSincronizar({ agora: proxima, proximaPermitida: proxima, ultima: AGORA, minimo }), true)
})

test('sem intervalo na resposta (função antiga no ar), não trava nada', () => {
  assert.equal(proximaApos(AGORA, 0), 0)
  assert.equal(proximaApos(AGORA, undefined), 0)
  assert.equal(proximaApos(0, 60), 0)
  assert.equal(podeSincronizar({ agora: AGORA, proximaPermitida: 0, minimo }), true)
})

test('recusa por plano: a espera vem do servidor, em minutos', () => {
  assert.equal(esperaDoPlano({ code: 'resource-exhausted', details: { espera: 42 } }), 42 * MIN)
  assert.equal(esperaDoPlano({ code: 'RESOURCE_EXHAUSTED', details: { espera: 1 } }), MIN)
  // o Firebase manda assim de verdade: com hífen e com prefixo
  assert.equal(esperaDoPlano({ code: 'functions/resource-exhausted', details: { espera: 7 } }), 7 * MIN)
})

test('qualquer outro erro não vira espera de plano', () => {
  assert.equal(esperaDoPlano({ code: 'unavailable' }), 0)
  assert.equal(esperaDoPlano({ code: 'unauthenticated' }), 0)
  assert.equal(esperaDoPlano(null), 0)
  assert.equal(esperaDoPlano({ code: 'resource-exhausted' }), 0, 'sem os minutos, não inventa')
  assert.equal(esperaDoPlano({ code: 'resource-exhausted', details: { espera: 0 } }), 0)
})

test('playback: relê quando a assinatura muda', () => {
  assert.equal(precisaRelerPlayback('abc', 'abc'), false)
  assert.equal(precisaRelerPlayback('abc', 'xyz'), true, 'outro aparelho mexeu')
  assert.equal(precisaRelerPlayback('abc', ''), true, 'este aparelho nunca leu')
})

test('playback: sem assinatura na resposta, relê como antes', () => {
  assert.equal(precisaRelerPlayback(undefined, 'abc'), true)
  assert.equal(precisaRelerPlayback(null, 'abc'), true)
  assert.equal(precisaRelerPlayback('', 'abc'), true)
  assert.equal(precisaRelerPlayback(123, 'abc'), true)
})

test('playback: "vazio" é uma assinatura como outra qualquer', () => {
  assert.equal(precisaRelerPlayback('vazio', 'vazio'), false, 'nada pela metade, e já sabíamos')
  assert.equal(precisaRelerPlayback('vazio', 'abc'), true, 'terminou tudo: precisa limpar aqui')
})

/* ── o código de erro das funções chamáveis vem com prefixo e hífen ───── */
const { eIndisponivel, temCodigo } = await import('@/utils/ritmoTrakt')

test('o código real do Firebase é reconhecido (era aqui que a proteção não ligava)', () => {
  // comparar 'functions/unavailable' com a constante 'UNAVAILABLE' por igualdade dá sempre falso
  assert.equal(['UNAVAILABLE'].includes('functions/unavailable'.toUpperCase()), false, 'o jeito antigo')
  assert.equal(eIndisponivel({ code: 'functions/unavailable' }), true, 'o jeito novo')
  assert.equal(temCodigo({ code: 'functions/resource-exhausted' }, 'RESOURCE_EXHAUSTED'), true)
})

test('Trakt fora do ar liga a pausa longa; limite de plano, não', () => {
  assert.equal(eIndisponivel({ code: 'functions/unavailable' }), true)
  assert.equal(eIndisponivel({ code: 'functions/deadline-exceeded' }), true)
  assert.equal(eIndisponivel({ code: '503' }), true)
  assert.equal(eIndisponivel({ code: 'functions/resource-exhausted', details: { espera: 30 } }), false,
    'limite de plano tem o relógio dele, e curto')
  assert.equal(eIndisponivel({ code: 'functions/unauthenticated' }), false)
  assert.equal(eIndisponivel(null), false)
})
