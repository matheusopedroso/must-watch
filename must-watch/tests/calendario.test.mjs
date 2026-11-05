import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  anoPermitido, anosDaPagina, juntarDataHora, limitar, mesPermitido, nomeDoDia, partesDe, permitido, semanasDoMes, separarDataHora,
  somarDiasIso, somarMeses, somarMesesIso, textoDoCampo, tituloDoMes,
} from '../src/utils/calendario.js'

test('as semanas de novembro de 2026: começa no domingo, 6 semanas, vizinhos nas pontas', () => {
  const s = semanasDoMes({ ano: 2026, mes: 10 }, { hoje: '2026-11-05', escolhido: '2026-11-12', min: '2026-11-05' })
  assert.equal(s.length, 6)
  assert.ok(s.every((sem) => sem.length === 7))
  assert.equal(s[0][0].iso, '2026-11-01') // 1º/11/2026 é domingo
  assert.equal(s[5][6].iso, '2026-12-12')
  assert.equal(s[5][6].doMes, false)
  const dia = (iso) => s.flat().find((c) => c.iso === iso)
  assert.equal(dia('2026-11-05').hoje, true)
  assert.equal(dia('2026-11-12').escolhido, true)
  assert.equal(dia('2026-11-04').desativado, true)
  assert.equal(dia('2026-11-05').desativado, false)
  // mês que começa no sábado
  assert.equal(semanasDoMes({ ano: 2026, mes: 7 })[0][6].iso, '2026-08-01')
})

test('andar entre meses e dias', () => {
  assert.deepEqual(somarMeses({ ano: 2026, mes: 11 }, 1), { ano: 2027, mes: 0 })
  assert.deepEqual(somarMeses({ ano: 2026, mes: 0 }, -1), { ano: 2025, mes: 11 })
  assert.equal(somarDiasIso('2026-12-31', 1), '2027-01-01')
  assert.equal(somarDiasIso('2026-03-01', -1), '2026-02-28')
  assert.equal(somarMesesIso('2026-01-31', 1), '2026-02-28')
  assert.equal(somarMesesIso('2024-01-31', 1), '2024-02-29')
  assert.equal(partesDe('nada'), null)
})

test('limites', () => {
  const lim = { min: '2026-11-05', max: '2027-02-03' }
  assert.equal(permitido('2026-11-04', lim), false)
  assert.equal(permitido('2027-02-03', lim), true)
  assert.equal(limitar('2026-01-01', lim), '2026-11-05')
  assert.equal(mesPermitido(2026, 9, lim), false) // outubro inteiro antes do mínimo
  assert.equal(mesPermitido(2026, 10, lim), true)
  assert.equal(mesPermitido(2027, 1, lim), true)
  assert.equal(mesPermitido(2027, 2, lim), false)
  assert.equal(anoPermitido(2025, lim), false)
  assert.equal(anoPermitido(2027, lim), true)
  assert.deepEqual(anosDaPagina(2026).slice(0, 2), [2016, 2017])
  assert.equal(anosDaPagina(2026).length, 12)
})

test('textos em português', () => {
  assert.equal(tituloDoMes({ ano: 2026, mes: 10 }), 'Novembro de 2026')
  assert.match(textoDoCampo('2026-11-12'), /^qui\.?, 12 de nov\.? de 2026$/)
  assert.match(nomeDoDia('2026-11-12'), /quinta-feira, 12 de novembro de 2026/)
  assert.equal(textoDoCampo(''), '')
})

test('data e hora (o datetime-local)', () => {
  assert.deepEqual(separarDataHora('2026-11-12T20:30'), { data: '2026-11-12', hora: '20:30' })
  assert.deepEqual(separarDataHora(''), { data: '', hora: '' })
  assert.equal(juntarDataHora('2026-11-12', '08:05'), '2026-11-12T08:05')
  assert.equal(juntarDataHora('2026-11-12', ''), '2026-11-12T00:00')
  assert.equal(juntarDataHora('', '08:05'), '')
})

test('nenhum campo de data nativo sobrou: todos usam o CampoData (components/campos/CampoData.vue)', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const lista = (pasta) => readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n)
    return statSync(c).isDirectory() ? lista(c) : n.endsWith('.vue') ? [c] : []
  })
  const nativos = lista('src').filter((p) => !p.endsWith('CampoData.vue') && /<input[^>]*type="(date|datetime-local)"/.test(readFileSync(p, 'utf8')))
  assert.deepEqual(nativos, [])
})

test('nenhuma lista nativa (<select>) fora dos campos do app: usam o CampoSelect', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const lista = (pasta) => readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n)
    return statSync(c).isDirectory() ? lista(c) : n.endsWith('.vue') ? [c] : []
  })
  // dentro do calendário (hora e minutos) fica o nativo: uma lista abrindo de outra janelinha fecharia a primeira
  const nativos = lista('src').filter((p) => !p.includes('components/campos/') && /<select[\s>]/.test(readFileSync(p, 'utf8')))
  assert.deepEqual(nativos, [])
})
