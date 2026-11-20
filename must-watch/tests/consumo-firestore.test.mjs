import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COTA_GRATIS, custoDoDia, diaDaCota, inicioDoMesDaCota, meiaNoiteDaCota, resumoDoConsumo,
} from '@/utils/consumoFirestore'

const H = 3600_000

test('o dia da cota é o do Pacífico (vira às 5h de Brasília no inverno de lá)', () => {
  // 16/11/2026 04:30 em Brasília (07:30 UTC) ainda é dia 15 no Pacífico (PST, -8h)
  assert.equal(diaDaCota(Date.UTC(2026, 10, 16, 7, 30)), '2026-11-15')
  assert.equal(diaDaCota(Date.UTC(2026, 10, 16, 8, 30)), '2026-11-16')
  assert.equal(meiaNoiteDaCota('2026-11-16'), Date.UTC(2026, 10, 16, 8)) // PST
  assert.equal(meiaNoiteDaCota('2026-07-01'), Date.UTC(2026, 6, 1, 7)) // PDT
  assert.equal(inicioDoMesDaCota(Date.UTC(2026, 10, 16, 12)), Date.UTC(2026, 10, 1, 7)) // 1/11 ainda PDT
})

test('custoDoDia: só o que passa da cota, a US$ 0,03 / 0,09 / 0,01 por 100 mil', () => {
  assert.equal(custoDoDia({ leituras: 50_000, gravacoes: 20_000, exclusoes: 0 }), 0)
  const c = custoDoDia({ leituras: 150_000, gravacoes: 120_000, exclusoes: 120_000 })
  assert.ok(Math.abs(c - (0.03 + 0.09 + 0.01)) < 1e-9)
})

test('resumoDoConsumo: soma por dia do Pacífico, excedente dia a dia e projeção do mês', () => {
  const agora = Date.UTC(2026, 10, 16, 15) // 16/11, meio do dia
  const hora = (dia, h) => meiaNoiteDaCota(dia) + h * H // o FIM da hora h
  const pontos = {
    leituras: [[hora('2026-11-15', 1), 60_000], [hora('2026-11-16', 1), 10_000], [hora('2026-11-16', 2), 5_000]],
    gravacoes: [[hora('2026-11-15', 3), 120_000], [hora('2026-11-16', 3), 40_000]],
    exclusoes: [],
  }
  const r = resumoDoConsumo(pontos, agora)
  assert.equal(r.hoje.dia, '2026-11-16')
  assert.equal(r.hoje.leituras, 15_000)
  assert.equal(r.hoje.gravacoes, 40_000)
  assert.ok(Math.abs(r.hoje.custo - (20_000 / 100_000) * 0.09) < 1e-9, 'hoje: 20 mil gravações a mais')
  const ontem = r.porDia.find((d) => d.dia === '2026-11-15')
  assert.ok(Math.abs(ontem.custo - ((10_000 / 100_000) * 0.03 + (100_000 / 100_000) * 0.09)) < 1e-9)
  assert.ok(Math.abs(r.mes.custo - (ontem.custo + r.hoje.custo)) < 1e-9)
  assert.ok(r.mes.projecao >= r.mes.custo, 'a projeção nunca fica abaixo do já gasto')
  assert.equal(r.hoje.vira, meiaNoiteDaCota('2026-11-17'))
  assert.equal(COTA_GRATIS.gravacoes, 20_000)
})

test('resumoDoConsumo: sem pontos, tudo zero', () => {
  const r = resumoDoConsumo({}, Date.UTC(2026, 10, 16, 15))
  assert.equal(r.hoje.leituras, 0)
  assert.equal(r.mes.custo, 0)
  assert.equal(r.mes.projecao, 0)
})

test('leiturasPorHora: as últimas 24 h, hora a hora, cada ponto na hora em que começou', async () => {
  const { leiturasPorHora, descreverFuncao } = await import('@/utils/consumoFirestore')
  const agora = Date.UTC(2026, 11, 20, 13, 37)
  const atual = Date.UTC(2026, 11, 20, 13)
  const pontos = [
    [atual - 30 * H, 999], // fora das 24 h
    [atual - 22 * H, 100], // fim da hora que começou 23 h antes: a primeira da lista
    [atual, 40], // a hora 12h–13h
    [agora, 7], // o pedaço da hora atual
  ]
  const l = leiturasPorHora(pontos, agora)
  assert.equal(l.length, 24)
  assert.equal(l[0].inicio, atual - 23 * H)
  assert.equal(l[0].n, 100)
  assert.equal(l[22].n, 40)
  assert.equal(l[23].n, 7)
  assert.equal(l.reduce((s, x) => s + x.n, 0), 147)
  assert.match(descreverFuncao('previalink'), /robôs/)
  assert.equal(descreverFuncao('xyz'), '')
})

test('prévia: o tipo da página e o robô pelo user-agent (functions/consumoFirestore.js)', async () => {
  const { createRequire } = await import('node:module')
  const { tipoDoCaminho, nomeDoAgente } = createRequire(import.meta.url)('../functions/consumoFirestore.js')
  assert.equal(tipoDoCaminho('/ator/123'), 'ator')
  assert.equal(tipoDoCaminho('/ator/mw-fulano'), 'ator (só do app)')
  assert.equal(tipoDoCaminho('/titulo/serie/4608'), 'título')
  assert.equal(tipoDoCaminho('/personagem/filme/1/neo'), 'personagem')
  assert.equal(nomeDoAgente('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), 'Googlebot')
  assert.equal(nomeDoAgente('Mozilla/5.0 (compatible; bingbot/2.0)'), 'bingbot')
  assert.equal(nomeDoAgente('WhatsApp/2.23.20'), 'WhatsApp')
  assert.equal(nomeDoAgente('Mozilla/5.0 (X11; Linux x86_64) Chrome/145.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/))'), 'meta-webindexer')
  assert.equal(nomeDoAgente('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148'), 'navegador (celular)')
})
