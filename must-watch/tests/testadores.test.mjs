/* Admin → Testadores: situação de cada pessoa (utils/testadores.js) e a montagem no servidor (functions/testadores.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { haQuanto, ordenarTestadores, resumoDosTestadores, situacaoDe } from '@/utils/testadores'

const require = createRequire(import.meta.url)
const { diasDaJanela, montarPessoa, diaLocal } = require('../functions/testadores.js')
const { resgatesDosConvites } = require('../functions/convites.js')

const DIA = 86_400_000
const AGORA = Date.UTC(2026, 9, 19, 18)

test('situação: novo, só entrou, ativo, fiel e sumiu', () => {
  assert.equal(situacaoDe({ entrouEm: AGORA - 3_600_000, ultimoUso: AGORA }, AGORA), 'novo')
  assert.equal(situacaoDe({ entrouEm: AGORA - 10 * DIA, ultimoUso: AGORA - 10 * DIA + 3_600_000 }, AGORA), 'so-entrou')
  assert.equal(situacaoDe({ entrouEm: AGORA - 10 * DIA, ultimoUso: null }, AGORA), 'so-entrou')
  assert.equal(situacaoDe({ entrouEm: AGORA - 10 * DIA, ultimoUso: AGORA - 2 * DIA, diasUso30: 4 }, AGORA), 'ativo')
  assert.equal(situacaoDe({ entrouEm: AGORA - 40 * DIA, ultimoUso: AGORA - DIA, diasUso30: 12 }, AGORA), 'fiel')
  assert.equal(situacaoDe({ entrouEm: AGORA - 40 * DIA, ultimoUso: AGORA - DIA, diasUso30: 3 }, AGORA), 'ativo')
  assert.equal(situacaoDe({ entrouEm: AGORA - 40 * DIA, ultimoUso: AGORA - 20 * DIA }, AGORA), 'sumiu')
})

test('lista: quem usa mais primeiro, filtro por situação e busca; resumo e "há quanto"', () => {
  const pessoas = [
    { uid: 'a', nome: 'Ana', entrouEm: AGORA - 40 * DIA, ultimoUso: AGORA - 20 * DIA },
    { uid: 'b', nome: 'Bia', email: 'bia@x.com', entrouEm: AGORA - 10 * DIA, ultimoUso: AGORA - DIA, diasUso30: 3 },
    { uid: 'c', nome: 'Caio', entrouEm: AGORA - 10 * DIA, ultimoUso: AGORA - DIA, diasUso30: 7 },
    { uid: 'd', nome: 'Duda', entrouEm: AGORA - 10 * DIA, ultimoUso: AGORA - 10 * DIA, canal: 'dublador' },
  ]
  assert.deepEqual(ordenarTestadores(pessoas, { agora: AGORA }).map((p) => p.uid), ['c', 'b', 'a', 'd'])
  assert.deepEqual(ordenarTestadores(pessoas, { situacao: 'ativo', agora: AGORA }).map((p) => p.uid), ['c', 'b'])
  assert.deepEqual(ordenarTestadores(pessoas, { busca: 'dublador', agora: AGORA }).map((p) => p.uid), ['d'])
  assert.deepEqual(resumoDosTestadores(pessoas, AGORA), { fiel: 0, ativo: 2, novo: 0, sumiu: 1, 'so-entrou': 1 })
  assert.equal(haQuanto(AGORA - 3_600_000, AGORA), 'hoje')
  assert.equal(haQuanto(AGORA - DIA, AGORA), 'ontem')
  assert.equal(haQuanto(AGORA - 5 * DIA, AGORA), 'há 5 dias')
  assert.equal(haQuanto(AGORA - 90 * DIA, AGORA), 'há 3 meses')
  assert.equal(haQuanto(null), '—')
})

test('servidor: a faixa dos últimos 30 dias (fuso de São Paulo) e a pessoa montada', () => {
  const hoje = diaLocal(AGORA)
  const anteontem = diaLocal(AGORA - 2 * DIA)
  const faixa = diasDaJanela([hoje, anteontem, '2020-01-01'], AGORA)
  assert.equal(faixa.length, 30)
  assert.equal(faixa[29], true)
  assert.equal(faixa[28], false)
  assert.equal(faixa[27], true)
  assert.equal(faixa.filter(Boolean).length, 2)
  const p = montarPessoa({
    resgate: { uid: 'u1', canal: 'dublador', codigo: 'MW-AAAA-BBBB', em: AGORA - 5 * DIA },
    usuario: { displayName: 'Flora', email: 'f@x.com', photoURL: null, providerData: [{}], metadata: { lastRefreshTime: new Date(AGORA - DIA).toUTCString() } },
    uso: { dias: [hoje, anteontem, '2020-01-01'] },
    vistos: 12, listas: 2, agora: AGORA,
  })
  assert.equal(p.nome, 'Flora')
  assert.equal(p.convite, 'MW-AAAA-BBBB')
  assert.equal(p.diasUso30, 2)
  assert.equal(p.diasUsoTotal, 3)
  assert.equal(p.ultimoUso, Math.floor((AGORA - DIA) / 1000) * 1000)
  assert.equal(p.google, true)
  // sem conta no Auth (apagada): ainda aparece, com o que o convite sabe
  const sem = montarPessoa({ resgate: { uid: 'u2', canal: 'sem-canal', em: AGORA }, agora: AGORA })
  assert.equal(sem.nome, '')
  assert.equal(sem.diasUso30, 0)
})

test('resgates: guardam o código do convite', () => {
  const r = resgatesDosConvites([{ id: 'MW-1', dados: { canal: 'Instagram', usadoPor: { u1: 10 } } }])
  assert.deepEqual(r, [{ uid: 'u1', canal: 'instagram', codigo: 'MW-1', em: 10 }])
})

test('emLotes: no máximo N ao mesmo tempo, resultado na ordem da lista', async () => {
  const { emLotes } = require('../functions/testadores.js')
  let ativos = 0
  let pico = 0
  const r = await emLotes([5, 1, 4, 2, 3, 6, 7], 3, async (n) => {
    ativos++; pico = Math.max(pico, ativos)
    await new Promise((ok) => setTimeout(ok, n))
    ativos--
    return n * 10
  })
  assert.deepEqual(r, [50, 10, 40, 20, 30, 60, 70])
  assert.ok(pico <= 3)
  assert.deepEqual(await emLotes([], 3, async () => 1), [])
})
