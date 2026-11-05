import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  alvosDaMaratona, avisoDoDia, contaDoPlano, diaEm, diasAte, diaTexto, duracaoTexto, horaEm, prazosRapidos, rotuloEpisodios, somarDias,
} from '../src/utils/maratona.js'

const ep = (t, e, min = 50) => ({ t, e, nome: `E${e}`, min })

test('dias: Brasília, somar e contar', () => {
  assert.equal(diaEm(Date.UTC(2026, 10, 6, 2, 0)), '2026-11-05') // 23h de quinta em Brasília
  assert.equal(horaEm(Date.UTC(2026, 10, 5, 23, 0)), 20)
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01')
  assert.equal(diasAte('2026-11-05', '2026-11-05'), 1)
  assert.equal(diasAte('2026-11-05', '2026-11-07'), 3)
  assert.equal(diasAte('2026-11-05', '2026-11-04'), 0)
})

test('prazos rápidos a partir de uma quinta (5/11/2026)', () => {
  const p = prazosRapidos('2026-11-05')
  assert.deepEqual(p.map((x) => [x.id, x.dia]), [
    ['amanha', '2026-11-06'], ['domingo', '2026-11-08'], ['semana', '2026-11-12'], ['duas', '2026-11-19'],
  ]) // a sexta é amanhã: não repete
  assert.equal(prazosRapidos('2026-11-06').find((x) => x.id === 'sexta').dia, '2026-11-13') // na sexta, a próxima
})

test('alvos: só lançados e não vistos, sem especiais; "ficar em dia" com mais de uma temporada', () => {
  const temporadas = [
    { numero: 0, episodios: [{ numero: 1, data: '2020-01-01' }] },
    { numero: 1, episodios: [1, 2, 3].map((n) => ({ numero: n, data: '2026-01-0' + n, duracao: 50 })) },
    { numero: 2, episodios: [{ numero: 1, data: '2026-10-01', duracao: 60 }, { numero: 2, data: '2026-12-01', duracao: 60 }] },
  ]
  const visto = (t, e) => t === 1 && e === 1
  const alvos = alvosDaMaratona(temporadas, visto, '2026-11-05')
  assert.deepEqual(alvos.map((a) => [a.id, a.episodios.map((x) => `${x.t}.${x.e}`)]), [
    ['t1', ['1.2', '1.3']], ['t2', ['2.1']], ['tudo', ['1.2', '1.3', '2.1']],
  ])
  assert.equal(alvosDaMaratona(temporadas, () => true, '2026-11-05').length, 0)
  // muitas temporadas: só as duas primeiras que faltam, e o "ficar em dia" com todas
  const muitas = [1, 2, 3, 4].map((n) => ({ numero: n, episodios: [{ numero: 1, data: '2020-01-01' }] }))
  assert.deepEqual(alvosDaMaratona(muitas, () => false, '2026-11-05').map((a) => [a.id, a.episodios.length]), [['t1', 1], ['t2', 1], ['tudo', 4]])
})

test('a conta: divide pelos dias, conta o que já viu hoje e o atraso', () => {
  const faltam = [ep(2, 1), ep(2, 2), ep(2, 3), ep(2, 4), ep(2, 5)]
  const c = contaDoPlano(faltam, '2026-11-05', '2026-11-07')
  assert.equal(c.porDia, 2)
  assert.deepEqual(c.hoje.map((x) => x.e), [1, 2])
  assert.equal(c.minutosHoje, 100)
  // já viu um hoje (eram 6, faltam 5): a parte de hoje é 2, falta 1
  assert.deepEqual(contaDoPlano(faltam, '2026-11-05', '2026-11-07', 1).hoje.map((x) => x.e), [1])
  // já viu os 2 de hoje: nada hoje
  assert.equal(contaDoPlano(faltam.slice(1), '2026-11-05', '2026-11-07', 2).hoje.length, 0)
  assert.equal(contaDoPlano(faltam, '2026-11-08', '2026-11-07').atrasado, true)
  // duração desconhecida vira a média dos outros
  assert.equal(contaDoPlano([ep(1, 1, 40), ep(1, 2, 0)], '2026-11-05', '2026-11-05').minutosHoje, 80)
})

test('textos', () => {
  assert.equal(duracaoTexto(45), '45 min')
  assert.equal(duracaoTexto(110), '1h50')
  assert.equal(duracaoTexto(120), '2h')
  assert.equal(rotuloEpisodios([ep(2, 4)]), 'T2E4')
  assert.equal(rotuloEpisodios([ep(2, 4), ep(2, 5)]), 'T2E4 e E5')
  assert.equal(rotuloEpisodios([ep(2, 4), ep(2, 5), ep(2, 6)]), 'T2E4, E5 e E6')
  assert.equal(rotuloEpisodios([ep(2, 10), ep(3, 1)]), 'T2E10 e T3E1')
  assert.equal(diaTexto('2026-11-05', '2026-11-05'), 'hoje')
  assert.equal(diaTexto('2026-11-06', '2026-11-05'), 'amanhã')
  assert.equal(diaTexto('2026-11-13', '2026-11-05'), 'sexta (13/11)')
})

test('o aviso do dia', () => {
  const plano = { nome: 'Ruptura', serieId: 95396, ate: '2026-11-07' }
  const faltam = [ep(2, 4, 55), ep(2, 5, 55), ep(2, 6, 55), ep(2, 7, 55)]
  const a = avisoDoDia(plano, faltam, '2026-11-06')
  assert.equal(a.acao, 'avisar')
  assert.equal(a.titulo, 'Ruptura · hoje: T2E4 e E5')
  assert.equal(a.corpo, '1h50 hoje. Depois, faltam 2 até amanhã.')
  assert.equal(a.link, '/episodio/95396/2/4')
  assert.match(avisoDoDia(plano, faltam.slice(2), '2026-11-07').corpo, /último dia/)
  assert.equal(avisoDoDia(plano, faltam.slice(2), '2026-11-06', 2), null) // já viu a parte de hoje (2 de 4, em 2 dias)
  assert.equal(avisoDoDia(plano, [], '2026-11-06').acao, 'terminou')
  assert.equal(avisoDoDia(plano, faltam, '2026-11-08').acao, 'venceu')
})
