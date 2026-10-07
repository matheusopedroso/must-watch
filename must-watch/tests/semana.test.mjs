/* Arte da semana do carrossel: fixa por 7 dias, outra na semana seguinte */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escolherDaSemana, semanaAtual } from '@/utils/semana'

test('semanaAtual: os 7 dias de uma semana dão o mesmo número; o 8º dá o seguinte', () => {
  // 1970-01-01 foi uma quinta; as semanas contam a partir dela
  const base = semanaAtual(new Date(2026, 9, 1)) // 1º/out/2026 (quinta)
  for (let d = 1; d <= 7; d++) assert.equal(semanaAtual(new Date(2026, 9, d)), base, `dia ${d}`)
  assert.equal(semanaAtual(new Date(2026, 9, 8)), base + 1)
})

test('semanaAtual: vira à meia-noite local, não no horário de Londres', () => {
  const quarta2359 = new Date(2026, 9, 7, 23, 59) // quarta, 23h59 daqui
  const quarta0001 = new Date(2026, 9, 7, 0, 1)
  assert.equal(semanaAtual(quarta2359), semanaAtual(quarta0001))
})

test('escolherDaSemana: mesma escolha na mesma semana, para a mesma obra', () => {
  const artes = ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.jpg']
  const escolha = escolherDaSemana(artes, 'filme:603', 2860)
  for (let i = 0; i < 5; i++) assert.equal(escolherDaSemana(artes, 'filme:603', 2860), escolha)
  assert.ok(artes.includes(escolha))
})

test('escolherDaSemana: varia entre semanas e entre obras', () => {
  const artes = ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.jpg']
  const porSemana = new Set(Array.from({ length: 12 }, (_, i) => escolherDaSemana(artes, 'serie:1399', 2860 + i)))
  assert.ok(porSemana.size > 1, 'em 12 semanas deveria trocar de arte')
  const porObra = new Set(['filme:1', 'filme:2', 'filme:3', 'filme:4', 'filme:5', 'filme:6'].map((c) => escolherDaSemana(artes, c, 2860)))
  assert.ok(porObra.size > 1, 'obras diferentes não deveriam cair todas na mesma arte')
})

test('escolherDaSemana: lista vazia → null; uma arte só → ela', () => {
  assert.equal(escolherDaSemana([], 'filme:1', 1), null)
  assert.equal(escolherDaSemana(['/unica.jpg'], 'filme:1', 99), '/unica.jpg')
})
