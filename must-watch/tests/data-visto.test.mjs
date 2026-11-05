import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diaDoVisto, quandoDoDia, rotuloDoVisto } from '@/utils/dataVisto'

const AGORA = new Date(2026, 10, 5, 16, 30).getTime() // 5 nov. 2026, 16h30 (fuso daqui)

test('o texto: hoje, ontem ou a data', () => {
  assert.equal(rotuloDoVisto(new Date(2026, 10, 5, 1).getTime(), AGORA), 'Visto hoje')
  assert.equal(rotuloDoVisto(new Date(2026, 10, 4, 23).getTime(), AGORA), 'Visto ontem')
  assert.match(rotuloDoVisto(new Date(2025, 2, 12, 20).getTime(), AGORA), /^Visto em 12 mar\.? 2025$/)
  assert.equal(rotuloDoVisto(true, AGORA), '') // marcação antiga sem data
  assert.equal(rotuloDoVisto(null, AGORA), '')
})

test('o dia do campo e o instante a gravar', () => {
  assert.equal(diaDoVisto(new Date(2025, 2, 12, 23, 59).getTime()), '2025-03-12')
  assert.equal(diaDoVisto(1), '')
  assert.equal(quandoDoDia('2025-03-12', AGORA), new Date(2025, 2, 12, 12).getTime()) // meio-dia
  assert.equal(quandoDoDia('2026-11-05', AGORA), AGORA) // hoje: agora
  assert.equal(quandoDoDia('2026-11-06', AGORA), null) // amanhã não
  assert.equal(quandoDoDia('', AGORA), null)
  assert.equal(quandoDoDia('2025', AGORA), null)
})
