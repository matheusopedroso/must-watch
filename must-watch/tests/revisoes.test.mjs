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

test('Trakt: as reproduções contam, sem repetir a vez que o app mandou para lá', async () => {
  const H = 3600000
  // importado do Trakt, visto 3 vezes
  const trakt = { visto: 'antes', quando: null, ultimaAssistidaEm: 900 * H, reproducoesTrakt: [100 * H, 500 * H, 900 * H] }
  assert.equal(vezesQueViu(trakt), 3)
  assert.equal(ultimaVez(trakt), 900 * H)
  assert.deepEqual(sessoesDoItem(trakt), [100 * H, 500 * H, 900 * H])
  // marcado no app e mandado ao Trakt (segundos depois): uma vez só
  const app = { visto: 'hoje', quando: 100 * H, reproducoesTrakt: [100 * H + 8000] }
  assert.equal(vezesQueViu(app), 1)
  // "Vi de novo" no app enquanto o Trakt ainda não sincronizou: soma na hora
  assert.equal(vezesQueViu(comRevisao(trakt, 1000 * H)), 4)
  // e depois que o Trakt recebe: continua 4
  assert.equal(vezesQueViu({ ...comRevisao(trakt, 1000 * H), reproducoesTrakt: [...trakt.reproducoesTrakt, 1000 * H + 8000] }), 4)
  // o dia corrigido no lápis: a reprodução antiga do Trakt não volta como vez a mais
  const corrigido = trocarUltimaVez({ visto: 'hoje', quando: 900 * H, reproducoesTrakt: [900 * H] }, 870 * H)
  assert.equal(vezesQueViu(corrigido), 1)
  assert.equal(ultimaVez(corrigido), 870 * H)
})

test('dia corrigido de um filme do Trakt: a data antiga some de vez', () => {
  const H = 3600000
  const item = trocarUltimaVez({ visto: 'antes', quando: null, ultimaAssistidaEm: 900 * H, reproducoesTrakt: [900 * H] }, 870 * H)
  assert.equal(ultimaVez(item), 870 * H)
  assert.equal(vezesQueViu(item), 1)
})

test('retrospectiva: o mais revisto do período (2 vezes ou mais)', async () => {
  const { resumoDoPeriodo } = await import('@/utils/retrospectiva')
  const d = (m, dia) => new Date(2026, m, dia, 20).getTime()
  const ano = { inicio: d(0, 1) - 86400000, fim: d(11, 31) }
  const itens = [
    { chave: 'filme:1', tipo: 'filme', titulo: 'A', quando: d(0, 10), revisoes: [d(5, 1)] },
    { chave: 'filme:2', tipo: 'filme', titulo: 'B', quando: d(1, 3), revisoes: [d(2, 1), d(3, 1)] },
    { chave: 'filme:3', tipo: 'filme', titulo: 'C', quando: d(2, 3) },
  ]
  const r = resumoDoPeriodo({ itens }, ano)
  assert.equal(r.maisRevisto.chave, 'filme:2')
  assert.equal(r.maisRevisto.vezesNoPeriodo, 3)
  assert.equal(resumoDoPeriodo({ itens: [itens[2]] }, ano).maisRevisto, null) // ninguém reviu
})
