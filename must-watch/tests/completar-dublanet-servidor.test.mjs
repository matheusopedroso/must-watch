/*
 * O "Completar com o DubLanet" no servidor (functions/completarDublanet.js), FASE 2: decide igual ao navegador e
 * conta o que gravaria, sem gravar. O motor é o de verdade (o mesmo do app); o TMDB, o índice e o fórum são de mentira.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const g = require('../functions/gerado/dublagem.cjs')
const { planoDaObra, simularRodada, listaDe } = require('../functions/completarDublanet.js')

const midia = {
  chave: 'filme:666277', tipo: 'filme', id: 666277, titulo: 'Vidas Passadas', tituloOriginal: 'Past Lives', ano: '2023', generoIds: [18],
  elenco: [
    { id: 1260481, nome: 'Greta Lee', personagem: 'Nora' },
    { id: 1387126, nome: 'Teo Yoo', personagem: 'Hae Sung' },
    { id: 2564137, nome: 'John Magaro', personagem: 'Arthur' },
  ],
  elencoSecundario: [],
}
const FICHA = 'Greta Lee (Nora): Samira Fernandes\nTeo Yoo (Hae Sung): Raphael Rossatto\nJohn Magaro (Arthur): Mauro Ramos'
const topico = { tid: 43616, titulo: 'Vidas Passadas (Past Lives)', anoBate: true }

function ctxDeMentira({ ficha = FICHA, fora = false, topicos = [topico] } = {}) {
  const pedidos = []
  const io = {
    buscarAtores: async () => [], origemDaPessoa: async () => null, desativadas: () => ({}), apelidos: () => ({}),
    dubladoresDoApp: async () => [{ id: 1001, nome: 'Samira Fernandes' }, { id: 1002, nome: 'Raphael Rossatto' }, { id: 1003, nome: 'Mauro Ramos' }],
  }
  return {
    pedidos,
    ctx: {
      motor: g.criarMotorDeImportacao(io),
      agora: 1_700_000_000_000,
      midiaDaObra: async (chave) => { pedidos.push(['tmdb', chave]); return midia },
      topicosDaObra: async () => ({ topicos, paraLer: topicos }),
      lerFicha: async (tid) => { pedidos.push(['ficha', tid]); if (fora) throw new Error('timeout'); return { ficha, titulo: 'Vidas Passadas' } },
    },
  }
}

test('servidor: a obra sem voz no elenco principal é completada pelo tópico (e sai da fila na própria gravação)', async () => {
  const { ctx } = ctxDeMentira()
  const p = await planoDaObra(ctx, { chave: 'filme:666277', dados: { faltaDublanet: true, atores: {} } })
  assert.equal(p.status, 'completado')
  assert.equal(p.vozes, 3)
  assert.equal(p.sairDaFila, false) // faltaDublanet: false vai junto com a gravação
  assert.ok(p.caminhos.includes('dublagens/filme:666277'))
  assert.ok(p.caminhos.includes('dubladores/1001'))
  assert.equal(p.url, 'https://www.dublanet.com.br/comunidade/showthread.php?tid=43616')
})

test('servidor: já completa ou já conferida pelo admin — não lê o tópico, só sai da fila', async () => {
  const comVozes = { atores: Object.fromEntries(midia.elenco.map((a, i) => [a.id, { lista: [{ id: 1001 + i, nome: `Dublador ${i}` }] }])), faltaDublanet: true }
  const a = ctxDeMentira()
  const p = await planoDaObra(a.ctx, { chave: 'filme:666277', dados: comVozes })
  assert.equal(p.status, 'completa')
  assert.equal(p.sairDaFila, true)
  assert.equal(a.pedidos.some(([q]) => q === 'ficha'), false)
  const b = ctxDeMentira()
  const q = await planoDaObra(b.ctx, { chave: 'filme:666277', dados: { dublanetConferido: 123, faltaDublanet: true } })
  assert.equal(q.status, 'ja-conferida')
  assert.equal(b.pedidos.length, 0) // nem o TMDB
})

test('servidor: sem tópico no índice — sem-dublanet (sai da fila)', async () => {
  const { ctx } = ctxDeMentira({ topicos: [] })
  const p = await planoDaObra(ctx, { chave: 'filme:666277', dados: { faltaDublanet: true } })
  assert.equal(p.status, 'sem-dublanet')
  assert.equal(p.sairDaFila, true)
})

test('servidor: o fórum caiu no meio — a rodada para ali (as próximas ficam na fila)', async () => {
  const { ctx } = ctxDeMentira({ fora: true })
  const r = await simularRodada(ctx, [{ chave: 'filme:666277', dados: { faltaDublanet: true } }, { chave: 'filme:1', dados: {} }])
  assert.equal(r.parou, 'dublanet-fora')
  assert.equal(r.obras, 0)
})

test('servidor: a rodada respeita o orçamento (com o espelho de cada dublador)', async () => {
  const { ctx } = ctxDeMentira()
  const fila = [1, 2, 3].map(() => ({ chave: 'filme:666277', dados: { faltaDublanet: true } }))
  const tudo = await simularRodada(ctx, fila)
  assert.equal(tudo.obras, 3)
  assert.ok(tudo.custo > tudo.gravacoes) // o espelho conta
  const curto = await simularRodada(ctx, fila, { maximoCusto: Math.ceil(tudo.custo / 3) })
  assert.equal(curto.obras, 1)
  assert.equal(curto.parou, 'orcamento')
})

test('servidor: a lista do ator como o app lê (sem "Por identificar"; o formato antigo de um só)', () => {
  assert.deepEqual(listaDe({ lista: [{ nome: 'Por identificar' }, { id: 1, nome: 'Samira Fernandes' }] }).map((d) => d.nome), ['Samira Fernandes'])
  assert.deepEqual(listaDe({ id: 2, nome: 'Raphael Rossatto' }).map((d) => d.nome), ['Raphael Rossatto'])
  assert.deepEqual(listaDe(null), [])
})

test('servidor: a simulação manual pula a obra sem ficha guardada e segue', async () => {
  const fora = ctxDeMentira({ fora: true }).ctx
  const r = await simularRodada(fora, [{ chave: 'filme:666277', dados: { faltaDublanet: true } }], { pularSemFicha: true })
  assert.equal(r.parou, null)
  assert.equal(r.porStatus['sem-ficha-guardada'], 1)
})

test('navegador: o Completar devolve QUANTAS divergências (o número, não .length de um número)', async () => {
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const fonte = readFileSync(join(import.meta.dirname, '..', 'src', 'services', 'importacaoEmLote.js'), 'utf8')
  const corpo = fonte.slice(fonte.indexOf('async function completarComDublanetDepois'))
  assert.doesNotMatch(corpo.slice(0, corpo.indexOf('\n}\n')), /divergencias\.length/)
})

/*
 * "Importar de todas as fontes" no título (18/12/2026): o admin pede a obra na hora. Completa, nunca troca — mesmo a
 * obra "completa" ou "já conferida" é lida; quem já tem voz fica; vozes adicionais entram só com a página provada
 * pelos nomes; a gravação confere que a obra não mudou depois do plano (base = alteradaEm).
 */
test('completar tudo: a obra completa ganha só o que falta (vozes adicionais), com a página provada pelos nomes', async () => {
  const FICHA_COM_VOZES = `${FICHA}\nOutras vozes: Guilherme Briggs, Mabel Cezar`
  const { ctx } = ctxDeMentira({ ficha: FICHA_COM_VOZES })
  ctx.motor = g.criarMotorDeImportacao({
    buscarAtores: async () => [], origemDaPessoa: async () => null, desativadas: () => ({}), apelidos: () => ({}),
    dubladoresDoApp: async () => [{ id: 1001, nome: 'Samira Fernandes' }, { id: 1002, nome: 'Raphael Rossatto' }, { id: 1003, nome: 'Mauro Ramos' }, { id: 1004, nome: 'Guilherme Briggs' }, { id: 1005, nome: 'Mabel Cezar' }],
  })
  const nomes = ['Samira Fernandes', 'Raphael Rossatto', 'Mauro Ramos']
  const completa = { alteradaEm: 77, dublanetConferido: 5, atores: Object.fromEntries(midia.elenco.map((a, i) => [a.id, { lista: [{ id: 1001 + i, nome: nomes[i] }] }])) }
  // sem pedir: como sempre (o lote nem lê)
  assert.equal((await planoDaObra(ctx, { chave: 'filme:666277', dados: completa })).status, 'ja-conferida')
  const p = await planoDaObra(ctx, { chave: 'filme:666277', dados: completa }, { completarTudo: true })
  assert.equal(p.status, 'completado')
  assert.equal(p.vozes, 0) // ninguém do elenco troca
  assert.equal(p.adicionais, 2)
  assert.equal(p.paraGravar.base, 77)
  assert.deepEqual(p.paraGravar.conferido.entradas, [])
  assert.deepEqual(p.paraGravar.conferido.vozesAdicionais.map((v) => v.nome), ['Guilherme Briggs', 'Mabel Cezar'])
})

test('completar tudo: sem nada novo, continua "sem-dublanet" (nada a gravar)', async () => {
  const { ctx } = ctxDeMentira()
  const nomes = ['Samira Fernandes', 'Raphael Rossatto', 'Mauro Ramos']
  const completa = { atores: Object.fromEntries(midia.elenco.map((a, i) => [a.id, { lista: [{ id: 1001 + i, nome: nomes[i] }] }])) }
  assert.equal((await planoDaObra(ctx, { chave: 'filme:666277', dados: completa }, { completarTudo: true })).status, 'sem-dublanet')
})
