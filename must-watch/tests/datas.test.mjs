/* Datas e horas em pt-BR (utils/datas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chaveDoDia, dataDoDia, dataHora, dataNumerica, diaDaSemana, diaMesCurto, diaMesHora, diaMesOuAno, formatarData, hora, paraData, semPonto,
} from '@/utils/datas'

const t = new Date(2026, 10, 3, 9, 5).getTime() // 03/11/2026 09:05, no fuso de quem roda

test('datas: os formatos prontos', () => {
  assert.equal(dataHora(t), '03/11/2026, 09:05')
  assert.equal(dataNumerica(t), '03/11/2026')
  assert.equal(diaMesHora(t), '03/11, 09:05')
  assert.equal(hora(t), '09:05')
  assert.equal(diaMesCurto(t), '03 de nov.')
  assert.equal(formatarData(t, 'dataCurta'), '03 de nov. de 2026')
  assert.equal(formatarData(t, 'dataExtenso'), '03 de novembro de 2026')
  assert.equal(formatarData(t, 'diaMes'), '03/11')
  assert.equal(formatarData(t, { day: '2-digit', month: 'short', year: '2-digit' }), '03 de nov. de 26')
  assert.equal(semPonto(formatarData(t, 'diaMesAbrev')), '3 de nov')
  assert.equal(diaDaSemana(t), 'terça')
  assert.equal(diaDaSemana(new Date(2026, 10, 7)), 'sábado')
  // aceita ms, ISO e Date
  assert.equal(dataNumerica(new Date(t)), '03/11/2026')
  assert.equal(dataNumerica(new Date(t).toISOString()), '03/11/2026')
  assert.throws(() => formatarData(t, 'naoExiste'))
})

test('datas: sem data, vazio (e quem chama escolhe o "—")', () => {
  for (const vazio of [null, undefined, '', 0, 'xyz', NaN]) {
    assert.equal(dataHora(vazio), '')
    assert.equal(paraData(vazio), null)
  }
  assert.equal(dataHora(null) || '—', '—')
})

test('datas: o ano só aparece quando não é o de agora', () => {
  const agora = new Date(2026, 10, 3).getTime()
  assert.equal(diaMesOuAno(new Date(2026, 0, 9), agora), '9 de jan.')
  assert.equal(diaMesOuAno(new Date(2025, 0, 9), agora), '9 de jan. de 2025')
  assert.equal(diaMesOuAno(null, agora), '')
})

test('datas: o dia local (chave e data do TMDB)', () => {
  assert.equal(chaveDoDia(new Date(2026, 0, 5, 23, 59)), '2026-01-05')
  assert.equal(chaveDoDia(new Date(2026, 0, 5).getTime()), '2026-01-05')
  const dia = dataDoDia('2026-11-03')
  assert.deepEqual([dia.getFullYear(), dia.getMonth(), dia.getDate(), dia.getHours()], [2026, 10, 3, 0])
  assert.equal(dataDoDia('2026-11-03T22:00:00Z').getDate(), 3) // só o dia do texto, sem fuso
  assert.equal(dataDoDia('2026'), null)
  assert.equal(dataDoDia(null), null)
  assert.equal(chaveDoDia(dataDoDia('2026-02-28')), '2026-02-28')
})
