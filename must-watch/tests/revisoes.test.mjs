import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comRevisao, semRevisao, sessoesDoItem, trocarUltimaVez, ultimaVez, vezesQueViu } from '@/utils/revisoes'

const filme = { chave: 'filme:1', visto: 'hoje', quando: 100 }

test('vezes, sessões e a última vez', () => {
  assert.equal(vezesQueViu(filme), 1)
  assert.equal(vezesQueViu(null), 0)
  const dois = comRevisao(filme, 500)
  assert.deepEqual(dois.revisoes, [500])
  assert.equal(dois.atualizadoEm, 500)
  assert.equal(vezesQueViu(dois), 2)
  assert.deepEqual(sessoesDoItem(dois), [100, 500])
  assert.equal(ultimaVez(dois), 500)
  // "já tinha visto" sem data: as revisões contam, a 1ª não tem data
  assert.deepEqual(sessoesDoItem({ visto: 'antes', revisoes: [300] }), [300])
  // do Trakt: a 1ª é a ultimaAssistidaEm
  assert.equal(ultimaVez({ ultimaAssistidaEm: 700 }), 700)
})

test('desfazer e corrigir o dia', () => {
  const tres = comRevisao(comRevisao(filme, 500), 900)
  assert.deepEqual(semRevisao(tres, 900, 1000).revisoes, [500])
  assert.equal(semRevisao(tres, 42), tres) // não tinha: igual
  assert.deepEqual(trocarUltimaVez(tres, 800).revisoes, [500, 800]) // a mais recente muda
  assert.equal(trocarUltimaVez(tres, 800).quando, 100)
  assert.deepEqual(trocarUltimaVez(tres, 50).revisoes, [50, 500]) // para trás: reordena
  const sem = trocarUltimaVez({ visto: 'antes', quando: null }, 300)
  assert.equal(sem.quando, 300)
  assert.equal(sem.visto, 'hoje')
})

test('retrospectiva: cada vez no período conta, o filme entra uma vez', async () => {
  const { resumoDoPeriodo } = await import('@/utils/retrospectiva')
  const d = (m, dia) => new Date(2026, m, dia, 20).getTime()
  const itens = [
    { chave: 'filme:1', tipo: 'filme', titulo: 'A', visto: 'hoje', quando: d(0, 10), revisoes: [d(5, 1), d(8, 1)] },
    { chave: 'filme:2', tipo: 'filme', titulo: 'B', visto: 'hoje', quando: d(2, 3) },
    { chave: 'filme:3', tipo: 'filme', titulo: 'C', visto: 'antes', quando: null, revisoes: [d(3, 4)] }, // viu antes; revisto em 2026
  ]
  const ano = resumoDoPeriodo({ itens }, { inicio: d(0, 1) - 86400000, fim: d(11, 31) })
  assert.deepEqual(ano.filmes.map((f) => f.chave), ['filme:1', 'filme:3', 'filme:2'])
  assert.equal(ano.revisoes, 3)
  assert.equal(ano.horas, Math.round((5 * 110) / 60)) // 5 vezes
  // só junho: o filme 1 entra pela revisão
  const junho = resumoDoPeriodo({ itens }, { inicio: d(5, 1) - 86400000, fim: d(5, 30) })
  assert.deepEqual(junho.filmes.map((f) => f.chave), ['filme:1'])
  assert.equal(junho.revisoes, 1)
})
