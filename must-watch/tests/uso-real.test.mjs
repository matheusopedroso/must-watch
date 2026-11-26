import { test } from 'node:test'
import assert from 'node:assert/strict'
import { somaDeHoje, usoCombinado } from '../src/services/usoReal.js'
import { diaDaCota, meiaNoiteDaCota } from '../src/utils/consumoFirestore.js'
import { motivoDaPausa } from '../src/utils/franquiaDiaria.js'

const agora = Date.parse('2026-11-26T13:00:00Z') // 10h em Brasília, 5h no Pacífico
const meiaNoite = meiaNoiteDaCota(diaDaCota(agora))
const H = 3600_000

test('soma de hoje: só as horas que terminam depois da meia-noite da cota (Pacífico)', () => {
  const pontos = {
    leituras: [[meiaNoite, 999], [meiaNoite + H, 100], [meiaNoite + 2 * H, 50]], // a 1ª é a última hora de ontem
    gravacoes: [[meiaNoite + H, 13_000], [agora, 2_000]],
    exclusoes: [[meiaNoite + H, 7]],
  }
  assert.deepEqual(somaDeHoje(pontos, agora), { leituras: 150, gravacoes: 15_000, exclusoes: 7 })
  assert.deepEqual(somaDeHoje({}, agora), { leituras: 0, gravacoes: 0, exclusoes: 0 })
})

test('uso combinado: o Monitoring + o que este navegador fez depois da consulta', () => {
  const consulta = { dia: diaDaCota(agora), leituras: 10_000, gravacoes: 50_000, exclusoes: 3, lidoEm: agora - 60_000, local: { leituras: 200, gravacoes: 900 } }
  const uso = usoCombinado(consulta, { leituras: 260, gravacoes: 1_000 }, agora)
  assert.deepEqual(uso, { leituras: 10_060, gravacoes: 50_100, exclusoes: 3, real: true, lidoEm: agora - 60_000 })
  // consulta de ontem (virou o dia da cota): não vale
  assert.equal(usoCombinado({ ...consulta, dia: '2000-01-01' }, { leituras: 5, gravacoes: 10 }, agora).real, false)
})

test('sem a consulta: a estimativa do navegador conta o espelho do servidor (e é marcada)', () => {
  const uso = usoCombinado(null, { leituras: 100, gravacoes: 1_000 }, agora)
  assert.equal(uso.real, false)
  assert.ok(uso.gravacoes > 1_000, 'o navegador não vê o espelho: a estimativa passa do que ele contou')
})

test('pausa pelo uso do projeto: gravações, leituras e agora exclusões', () => {
  assert.match(motivoDaPausa({ gravacoes: 15_000 }), /15\.000 gravações hoje no projeto/)
  assert.match(motivoDaPausa({ leituras: 40_000 }), /leituras hoje no projeto/)
  assert.match(motivoDaPausa({ exclusoes: 15_000 }), /exclusões hoje no projeto/)
  assert.equal(motivoDaPausa({ leituras: 1, gravacoes: 1, exclusoes: 1 }), null)
})
