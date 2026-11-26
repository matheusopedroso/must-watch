/* A franquia diária do Firestore (utils/franquiaDiaria.js): o dia do Pacífico, a renovação e o custo */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { custoDasGravacoes, diaDaFranquia, gravacoesDoDia, perguntaPertoDoLimite, proximaRenovacao, somarGravacoes } from '@/utils/franquiaDiaria'

const H = 3_600_000

test('o dia da franquia é o do Pacífico; renova à meia-noite de lá (4h ou 5h em Brasília)', () => {
  // 27/10/2026 03:59 em Brasília (06:59 UTC) ainda é dia 26 no Pacífico (PDT, UTC-7)
  assert.equal(diaDaFranquia(Date.UTC(2026, 9, 27, 6, 59)), '2026-10-26')
  assert.equal(diaDaFranquia(Date.UTC(2026, 9, 27, 7, 1)), '2026-10-27')
  // de tarde, a próxima renovação é 07:00 UTC do dia seguinte (= 04:00 em Brasília)
  assert.equal(proximaRenovacao(Date.UTC(2026, 9, 27, 15, 0)), Date.UTC(2026, 9, 28, 7, 0))
  // fora do horário de verão dos EUA (PST, UTC-8): 08:00 UTC (= 05:00 em Brasília)
  assert.equal(proximaRenovacao(Date.UTC(2026, 11, 10, 15, 30, 12, 345)), Date.UTC(2026, 11, 11, 8, 0))
})

test('custo: as gravações do app + o espelho de cada dublador no servidor', () => {
  assert.equal(custoDasGravacoes(['dublagens/filme:1', 'dubladores/t5', 'dubladores/t6', 'pessoas/x']), 4 + 2 * 2)
  assert.equal(custoDasGravacoes([]), 0)
})

test('contador: soma no mesmo dia e recomeça quando a franquia renova', () => {
  const tarde = Date.UTC(2026, 9, 27, 15, 0)
  let c = somarGravacoes(null, 100, tarde)
  c = somarGravacoes(c, 50, tarde + H)
  assert.equal(gravacoesDoDia(c, tarde + 2 * H), 150)
  assert.equal(gravacoesDoDia(c, proximaRenovacao(tarde) + 1), 0)
  assert.deepEqual(somarGravacoes(c, 7, proximaRenovacao(tarde) + 1), { dia: '2026-10-28', gravacoes: 7 })
  assert.equal(gravacoesDoDia(null), 0)
})

test('motivoDaPausa: gravações ou leituras perto do limite grátis', async () => {
  const { motivoDaPausa, LIMITE_DA_IMPORTACAO, LIMITE_LEITURAS_DA_AUTOMACAO } = await import('@/utils/franquiaDiaria')
  assert.equal(motivoDaPausa({ leituras: 100, gravacoes: 100 }), null)
  assert.equal(motivoDaPausa({ gravacoes: LIMITE_DA_IMPORTACAO }), '15.000 gravações hoje no projeto')
  assert.equal(motivoDaPausa({ leituras: LIMITE_LEITURAS_DA_AUTOMACAO + 1 }), '40.001 leituras hoje no projeto')
  assert.equal(motivoDaPausa({ gravacoes: 10 }, { limiteGravacoes: 10 }), '10 gravações hoje no projeto')
  assert.equal(motivoDaPausa(), null)
})

test('antes de gravar: com cota, sem pergunta; perto do limite, pergunta com o motivo e a renovação', () => {
  assert.equal(perguntaPertoDoLimite({ leituras: 1000, gravacoes: 2000, exclusoes: 0 }, '04:00'), null)
  const g = perguntaPertoDoLimite({ leituras: 0, gravacoes: 15_200 }, '04:00', { caminho: 'dublagens/filme:603' })
  assert.equal(g.titulo, 'Continuar mesmo assim?')
  assert.match(g.mensagem, /^15\.200 gravações hoje no projeto, perto do limite grátis/)
  assert.match(g.mensagem, /\(dublagens\/filme:603\)/)
  assert.match(g.mensagem, /renova às 04:00\.$/)
  assert.equal(g.confirmar, 'Continuar mesmo assim')
  assert.equal(g.cancelar, 'Agora não')
  assert.match(perguntaPertoDoLimite({ leituras: 41_000 }).mensagem, /^41\.000 leituras/)
  assert.match(perguntaPertoDoLimite({ exclusoes: 16_000 }).mensagem, /^16\.000 exclusões/)
  assert.doesNotMatch(perguntaPertoDoLimite({ gravacoes: 15_000 }).mensagem, /renova/)
  const busca = perguntaPertoDoLimite({ gravacoes: 15_000 }, '', { titulo: 'Buscar a dublagem mesmo assim?', acao: 'Buscar a dublagem grava a obra' })
  assert.equal(busca.titulo, 'Buscar a dublagem mesmo assim?')
  assert.match(busca.mensagem, /limite grátis do Firestore\. Buscar a dublagem grava a obra\.$/)
})
