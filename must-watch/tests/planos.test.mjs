import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LIMITES,
  PLANOS,
  PLANO_PADRAO,
  RECURSOS,
  atingiuLimite,
  limiteDe,
  nivelDe,
  nomeDoPlano,
  planoDaConta,
  planoQueLibera,
  planoValido,
  pode,
} from '../src/utils/planos.js'

test('os planos sobem em nível, do grátis para o topo', () => {
  assert.deepEqual(PLANOS.map((p) => p.id), ['gratis', 'pro', 'cinefilo'])
  assert.ok(nivelDe('gratis') < nivelDe('pro'))
  assert.ok(nivelDe('pro') < nivelDe('cinefilo'))
})

test('grátis não passa no que é do Pro', () => {
  for (const recurso of ['cores', 'banner', 'abas', 'abertura', 'agenda']) {
    assert.equal(pode('gratis', recurso), false, recurso)
    assert.equal(planoQueLibera(recurso), 'pro', recurso)
  }
})

test('o plano de cima herda tudo o que o de baixo libera', () => {
  for (const recurso of Object.keys(RECURSOS)) {
    if (pode('pro', recurso)) assert.equal(pode('cinefilo', recurso), true, recurso)
    if (pode('gratis', recurso)) assert.equal(pode('pro', recurso), true, recurso)
  }
})

test('a IA é só do Cinéfilo — é o que dá motivo ao terceiro plano', () => {
  assert.equal(pode('gratis', 'ia'), false)
  assert.equal(pode('pro', 'ia'), false)
  assert.equal(pode('cinefilo', 'ia'), true)
})

test('recurso que não está na tabela é livre (nada nasce bloqueado por engano)', () => {
  assert.equal(pode('gratis', 'formato-do-cartao'), true)
  assert.equal(pode('gratis', 'nao-me-mostre'), true)
})

test('plano inventado ou ausente cai no grátis', () => {
  assert.equal(planoDaConta(null), PLANO_PADRAO)
  assert.equal(planoDaConta({}), PLANO_PADRAO)
  assert.equal(planoDaConta({ plano: 'imperador' }), PLANO_PADRAO)
  assert.equal(pode('imperador', 'cores'), false, 'nível desconhecido não vira passe livre')
  assert.equal(planoValido('pro'), true)
  assert.equal(planoValido('imperador'), false)
})

test('claim de plano vale; admin vale como Cinéfilo (para conferir sem assinar)', () => {
  assert.equal(planoDaConta({ plano: 'pro' }), 'pro')
  assert.equal(planoDaConta({ admin: true }), 'cinefilo')
  assert.equal(planoDaConta({ admin: true, plano: 'gratis' }), 'cinefilo', 'admin vence a claim')
})

test('limites: o grátis é o mais apertado e o Cinéfilo não tem teto', () => {
  assert.ok(limiteDe('gratis', 'listas') < limiteDe('pro', 'listas'))
  assert.equal(limiteDe('cinefilo', 'listas'), null)
  assert.equal(limiteDe('cinefilo', 'titulosOcultos'), null)
  // Trakt: quanto melhor o plano, menor a espera
  assert.ok(LIMITES.gratis.traktMinutos > LIMITES.pro.traktMinutos)
  assert.ok(LIMITES.pro.traktMinutos > LIMITES.cinefilo.traktMinutos)
})

test('limite desconhecido não trava nada', () => {
  assert.equal(limiteDe('gratis', 'coisa-que-nao-existe'), null)
  assert.equal(atingiuLimite('gratis', 'coisa-que-nao-existe', 9999), false)
})

test('bater no teto: o limite é o número que NÃO pode mais ser ultrapassado', () => {
  assert.equal(atingiuLimite('gratis', 'listas', 2), false, 'com 2 ainda cria a terceira')
  assert.equal(atingiuLimite('gratis', 'listas', 3), true, 'com 3 acabou')
  assert.equal(atingiuLimite('gratis', 'listas', 9), true)
  assert.equal(atingiuLimite('cinefilo', 'listas', 9999), false, 'sem teto, nunca bate')
})

test('o nome do plano é o que a tela mostra', () => {
  assert.equal(nomeDoPlano('cinefilo'), 'Cinéfilo')
  assert.equal(nomeDoPlano('nada disso'), 'Grátis', 'desconhecido cai no grátis')
})
