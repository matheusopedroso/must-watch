import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LIMITES,
  PLANOS,
  PLANO_PADRAO,
  RECURSOS,
  atingiuLimite,
  identidadeDoPlano,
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
  for (const recurso of ['cores', 'abas', 'abertura', 'agenda']) {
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
  assert.equal(pode('gratis', 'abas'), false, 'o resto não mudou')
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

/* ── a tela de /planos ─────────────────────────────────────────────── */
const {
  CHAVES_DE_LIMITE, comparativoDePlanos: comparativo, textoDoLimite: texto,
} = await import('../src/utils/planos.js')

test('comparativo: um bloco por plano, na ordem do mais barato para o mais caro', () => {
  reporMatrizPadrao()
  const c = comparativo()
  assert.deepEqual(c.map((p) => p.id), ['gratis', 'pro', 'cinefilo'])
  assert.deepEqual(c.map((p) => p.herdaDe), [null, 'Grátis', 'Pro'])
})

test('comparativo: lista TODOS os recursos, marcando o que entra e o que não entra', () => {
  reporMatrizPadrao()
  const [gratis, pro] = comparativo()
  assert.deepEqual(gratis.recursos.map((r) => r.id), Object.keys(RECURSOS))
  assert.equal(gratis.recursos.every((r) => !r.incluso), true, 'no padrão, o Grátis não tem nenhum')
  assert.equal(pro.recursos.find((r) => r.id === 'cores').incluso, true)
  assert.equal(pro.recursos.find((r) => r.id === 'ia').incluso, false)
})

test('comparativo: "novo" é o que o plano acrescenta em relação ao de baixo', () => {
  reporMatrizPadrao()
  const [gratis, pro, cinefilo] = comparativo()
  assert.equal(gratis.recursos.some((r) => r.novo), false, 'o primeiro não acrescenta a ninguém')
  assert.equal(pro.recursos.find((r) => r.id === 'cores').novo, true)
  assert.equal(cinefilo.recursos.find((r) => r.id === 'cores').novo, false, 'já vinha do Pro')
  assert.equal(cinefilo.recursos.find((r) => r.id === 'ia').novo, true)
})

test('comparativo: sai da MATRIZ, não de lista escrita à mão — mover um recurso muda a tela', () => {
  aplicarMatriz({ recursos: { cores: { gratis: true, pro: true, cinefilo: true } } })
  const [gratis, pro] = comparativo()
  assert.equal(gratis.recursos.find((r) => r.id === 'cores').incluso, true)
  assert.equal(pro.recursos.find((r) => r.id === 'cores').novo, false, 'o Pro não acrescenta o que o Grátis já tem')
  reporMatrizPadrao()
})

test('comparativo: plano caro com MENOS que o barato não marca nada como novo', () => {
  aplicarMatriz({ recursos: { cores: { gratis: true, pro: false, cinefilo: false } } })
  const [, pro] = comparativo()
  const cores = pro.recursos.find((r) => r.id === 'cores')
  assert.equal(cores.incluso, false)
  assert.equal(cores.novo, false)
  reporMatrizPadrao()
})

test('limites: "melhorou" entende que no Trakt menos minutos é melhor', () => {
  reporMatrizPadrao()
  const [gratis, pro, cinefilo] = comparativo()
  const trakt = (p) => p.limites.find((l) => l.chave === 'traktMinutos')
  const listas = (p) => p.limites.find((l) => l.chave === 'listas')
  assert.equal(trakt(gratis).melhorou, false)
  assert.equal(trakt(pro).melhorou, true, '15 min ganha de 60')
  assert.equal(listas(pro).melhorou, true, '30 ganha de 3')
  assert.equal(listas(cinefilo).melhorou, true, 'sem limite ganha de 30')
})

test('limites: número igual ao do plano de baixo não é melhora', () => {
  aplicarMatriz({ limites: { gratis: { listas: 10 }, pro: { listas: 10 }, cinefilo: { listas: 10 } } })
  const [, pro] = comparativo()
  assert.equal(pro.limites.find((l) => l.chave === 'listas').melhorou, false)
  reporMatrizPadrao()
})

test('o texto do limite é o que vai na tela', () => {
  assert.equal(texto('listas', null), 'Sem limite')
  assert.equal(texto('listas', 1), '1 lista')
  assert.equal(texto('listas', 30), '30 listas')
  assert.equal(texto('titulosOcultos', 200), '200 títulos')
  assert.equal(texto('traktMinutos', 60), 'A cada hora')
  assert.equal(texto('traktMinutos', 120), 'A cada 2 horas')
  assert.equal(texto('traktMinutos', 15), 'A cada 15 minutos')
  assert.equal(texto('chave-nova', 7), '7', 'limite que eu não previ ainda mostra o número')
})

test('o rótulo público do limite é usado quando o nome técnico ficaria estranho na tela', () => {
  reporMatrizPadrao()
  const nomes = comparativo()[0].limites.map((l) => l.nome)
  assert.deepEqual(nomes, ['Listas criadas', 'Títulos escondidos', 'Sincronizar com o Trakt', 'Dubladores seguidos'])
  // a tela de admin continua com o nome técnico, que é o que descreve o campo numérico
  assert.equal(CHAVES_DE_LIMITE.traktMinutos.nome, 'Minutos entre sincronizações do Trakt')
})

import { avisoLimiteDubladores, textoDoLimite as textoLimite } from '@/utils/planos'

test('dubladores seguidos: texto do limite e aviso de quem passou do teto', () => {
  reporMatrizPadrao()
  assert.equal(textoLimite('dubladores', 5), '5 dubladores')
  assert.equal(textoLimite('dubladores', 1), '1 dublador')
  assert.equal(textoLimite('dubladores', null), 'Sem limite')
  assert.match(avisoLimiteDubladores('gratis'), /^O plano Grátis segue até 5 dubladores\./)
})

test('selo: cada plano tem a sua letra e uma cor fixa; desligado em todos vira um traço', () => {
  assert.deepEqual(identidadeDoPlano('pro'), { nome: 'Pro', letra: 'P', cor: '233, 182, 73' })
  assert.deepEqual(identidadeDoPlano('cinefilo'), { nome: 'Cinéfilo', letra: 'C', cor: '170, 128, 232' })
  assert.equal(identidadeDoPlano(null).letra, '–')
  const letras = PLANOS.map((p) => p.letra)
  assert.equal(new Set(letras).size, letras.length) // nenhuma letra repetida
})

test('plano ainda desconhecido (null, a conta carregando): a aparência mantém a escolha, sem piscar', async () => {
  const { destaqueAplicado, abasEscolhidas, aberturaAplicada } = await import('../src/utils/aparencia.js')
  const { agendaAplicada } = await import('../src/utils/agenda.js')
  const aparencia = { destaque: 'coral', abas: ['dubladores', 'busca'], abasVistas: ['inicio', 'busca', 'descobrir', 'o-que-ver', 'dubladores'], abertura: 'busca' }
  assert.equal(destaqueAplicado(aparencia, null), 'coral')
  assert.equal(destaqueAplicado(aparencia, 'gratis'), 'dourado') // conferido e sem o plano: o padrão
  assert.deepEqual(abasEscolhidas(aparencia, null).map((a) => a.id), ['dubladores', 'busca'])
  assert.equal(aberturaAplicada(aparencia, null).id, 'busca')
  const agenda = Array.from({ length: 7 }, (_, i) => ({ sigla: String(i), propria: true }))
  assert.equal(agendaAplicada(agenda, null), agenda)
})
