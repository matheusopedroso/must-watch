/* Descobrir → Cinema: semanas de estreia (quinta a quarta) e os três blocos */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocosDoCinema, inicioDaSemana } from '@/utils/cinema'
import { chaveDoDia as dataLocal } from '@/utils/datas'

const dia = (texto) => new Date(`${texto}T15:00:00`)

test('a semana de cinema começa na quinta (a própria, ou a anterior)', () => {
  assert.equal(dataLocal(inicioDaSemana(dia('2026-10-22'))), '2026-10-22') // quinta
  assert.equal(dataLocal(inicioDaSemana(dia('2026-10-19'))), '2026-10-15') // segunda → quinta anterior
  assert.equal(dataLocal(inicioDaSemana(dia('2026-10-21'))), '2026-10-15') // quarta → ainda a semana da quinta 15
  assert.equal(dataLocal(inicioDaSemana(dia('2026-11-01'))), '2026-10-29') // domingo, virando o mês
})

test('blocos: estreias da semana, em cartaz antes dela e uma faixa por quinta em breve', () => {
  const [semana, cartaz, breve] = blocosDoCinema(dia('2026-10-19'), { emCartaz: 4, emBreve: 3 })
  assert.deepEqual(semana.periodos.map((p) => [p.inicio, p.fim, p.selo]), [['2026-10-15', '2026-10-21', 'Estreia']])
  assert.deepEqual(cartaz.periodos.map((p) => [p.inicio, p.fim]), [['2026-09-17', '2026-10-14']])
  assert.deepEqual(breve.periodos.map((p) => [p.inicio, p.fim]), [['2026-10-22', '2026-10-28'], ['2026-10-29', '2026-11-04'], ['2026-11-05', '2026-11-11']])
  assert.match(breve.periodos[0].nome, /^Próxima quinta, 22 de out/)
  assert.match(breve.periodos[1].nome, /^Quinta, 29 de out/)
  assert.equal(breve.periodos[1].selo, '29 de out')
  // as chaves não se repetem (são as chaves das faixas)
  const chaves = [semana, cartaz, breve].flatMap((b) => b.periodos.map((p) => p.chave))
  assert.equal(new Set(chaves).size, chaves.length)
})
