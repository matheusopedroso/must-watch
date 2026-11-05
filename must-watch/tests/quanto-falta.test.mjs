/* Quanto falta para terminar a série */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { duracaoCurta, quantoFalta, textoFaltaCurto, textoQuantoFalta } from '@/utils/quantoFalta'

const DIA = 86_400_000
const AGORA = Date.UTC(2026, 9, 19, 15)

test('episódios e horas que faltam; sem a duração do TMDB, 42 min e "~"', () => {
  assert.deepEqual(textoQuantoFalta(quantoFalta({ lancados: 20, vistos: 6, duracao: 43, agora: AGORA })), { linha: 'Faltam 14 episódios · 10h', ritmo: '' })
  assert.deepEqual(textoQuantoFalta(quantoFalta({ lancados: 8, vistos: 7, agora: AGORA })), { linha: 'Falta 1 episódio · ~42 min', ritmo: '' })
  assert.equal(quantoFalta({ lancados: 8, vistos: 8 }), null) // em dia
  assert.equal(quantoFalta({ lancados: 8, vistos: 9 }), null) // viu especial a mais: não fica negativo
})

test('ritmo: episódios desta série nas últimas 4 semanas (2 ou mais)', () => {
  const vistosEm = [1, 2, 5, 8, 9, 12, 15, 20, 26, 27, 40].map((d) => AGORA - d * DIA) // 10 nas últimas 4 semanas
  const r = quantoFalta({ lancados: 30, vistos: 11, duracao: 50, vistosEm, agora: AGORA })
  assert.equal(r.porSemana, 2.5)
  assert.equal(r.semanas, 8) // 19 / 2,5
  assert.equal(textoQuantoFalta(r).ritmo, 'No seu ritmo (3 por semana), termina em ~8 semanas')
  // quase no fim: "ainda esta semana"
  assert.equal(textoQuantoFalta(quantoFalta({ lancados: 12, vistos: 10, vistosEm, agora: AGORA })).ritmo, 'No seu ritmo (3 por semana), termina ainda esta semana')
  // 1 só no mês (ou nenhum): sem estimativa
  assert.equal(quantoFalta({ lancados: 30, vistos: 2, vistosEm: [AGORA - DIA, AGORA - 60 * DIA], agora: AGORA }).semanas, null)
  // 2 no mês: menos de 1 por semana
  assert.match(textoQuantoFalta(quantoFalta({ lancados: 30, vistos: 2, vistosEm: [AGORA - DIA, AGORA - 20 * DIA], agora: AGORA })).ritmo, /menos de 1 por semana/)
})

test('duração curta: minutos, horas e meia hora', () => {
  assert.equal(duracaoCurta(45), '45 min')
  assert.equal(duracaoCurta(600), '10h')
  assert.equal(duracaoCurta(95), '1h30')
  assert.equal(duracaoCurta(119), '2h')
})

test('a linha curta, visível embaixo do progresso', () => {
  const vistosEm = [1, 2, 5, 8, 9, 12, 15, 20, 26, 27, 40].map((d) => AGORA - d * DIA)
  assert.equal(textoFaltaCurto(quantoFalta({ lancados: 20, vistos: 6, duracao: 43, agora: AGORA })), 'Faltam 14 episódios · 10h')
  assert.equal(textoFaltaCurto(quantoFalta({ lancados: 30, vistos: 11, duracao: 50, vistosEm, agora: AGORA })), 'Faltam 19 episódios · 16h · no seu ritmo, ~8 semanas')
  assert.equal(textoFaltaCurto(quantoFalta({ lancados: 12, vistos: 10, duracao: 50, vistosEm, agora: AGORA })), 'Faltam 2 episódios · 1h30 · no seu ritmo, ainda esta semana')
  assert.equal(textoFaltaCurto(quantoFalta({ lancados: 8, vistos: 8 })), '') // em dia: nada
})
