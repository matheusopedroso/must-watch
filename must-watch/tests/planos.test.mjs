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

/* ── a matriz configurável ─────────────────────────────────────────────── */
const {
  aplicarMatriz, ehMatrizPadrao, incoerencias, matrizAtual, matrizPadrao, normalizarMatriz, reporMatrizPadrao,
} = await import('../src/utils/planos.js')

test('sem matriz, vale o padrão do código', () => {
  reporMatrizPadrao()
  assert.equal(ehMatrizPadrao(), true)
  assert.equal(pode('gratis', 'cores'), false)
  assert.equal(pode('pro', 'cores'), true)
})

test('a matriz move recurso de plano — e a trava acompanha', () => {
  aplicarMatriz({ recursos: { cores: { gratis: true, pro: true, cinefilo: true } } })
  assert.equal(pode('gratis', 'cores'), true, 'cores viraram grátis')
  assert.equal(pode('gratis', 'banner'), false, 'o resto não mudou')
  assert.equal(planoQueLibera('cores'), 'gratis')
  reporMatrizPadrao()
})

test('recurso desligado em todos os planos fica indisponível para todo mundo', () => {
  aplicarMatriz({ recursos: { ia: { gratis: false, pro: false, cinefilo: false } } })
  assert.equal(pode('cinefilo', 'ia'), false)
  assert.equal(planoQueLibera('ia'), null, 'sem plano que libere')
  reporMatrizPadrao()
})

test('a matriz troca os limites', () => {
  aplicarMatriz({ limites: { gratis: { listas: 10, traktMinutos: 30 } } })
  assert.equal(limiteDe('gratis', 'listas'), 10)
  assert.equal(limiteDe('gratis', 'traktMinutos'), 30)
  assert.equal(limiteDe('gratis', 'titulosOcultos'), 10, 'o que não veio fica no padrão')
  assert.equal(limiteDe('pro', 'listas'), 30, 'outro plano não é tocado')
  reporMatrizPadrao()
})

test('documento ruim não bagunça nada: cai no padrão campo a campo', () => {
  aplicarMatriz({
    recursos: { cores: { gratis: 'sim', pro: null }, inventado: { gratis: true } },
    limites: { gratis: { listas: -5, traktMinutos: 99999 }, planoQueNaoExiste: { listas: 1 } },
  })
  assert.equal(pode('gratis', 'cores'), false, 'string não é booleano: volta ao padrão')
  assert.equal(pode('pro', 'cores'), true)
  assert.equal(limiteDe('gratis', 'listas'), 3, 'número fora da faixa volta ao padrão')
  assert.equal(limiteDe('gratis', 'traktMinutos'), 60)
  assert.equal('inventado' in matrizAtual().recursos, false, 'recurso que não existe é descartado')
  assert.equal('planoQueNaoExiste' in matrizAtual().limites, false)
  reporMatrizPadrao()
})

test('lixo no lugar da matriz vira o padrão inteiro', () => {
  for (const ruim of [null, undefined, 'texto', 42, []]) {
    assert.deepEqual(normalizarMatriz(ruim), matrizPadrao(), String(ruim))
  }
})

test('"sem limite" só vale onde faz sentido', () => {
  const m = normalizarMatriz({ limites: { gratis: { listas: null, traktMinutos: null } } })
  assert.equal(m.limites.gratis.listas, null, 'listas aceita sem limite')
  assert.equal(m.limites.gratis.traktMinutos, 60, 'o Trakt sempre tem espera: volta ao padrão')
})

test('aponta o plano que tem MENOS que um mais barato (quase sempre engano)', () => {
  assert.deepEqual(incoerencias(matrizPadrao()), [], 'o padrão é coerente')
  const torto = normalizarMatriz({ recursos: { cores: { gratis: true, pro: false, cinefilo: true } } })
  assert.deepEqual(incoerencias(torto), [{ recurso: 'cores', plano: 'pro' }])
})

test('a matriz não inventa plano nem recurso', () => {
  const m = normalizarMatriz({})
  assert.deepEqual(Object.keys(m.recursos).sort(), Object.keys(RECURSOS).sort())
  assert.deepEqual(Object.keys(m.limites).sort(), PLANOS.map((p) => p.id).sort())
})
