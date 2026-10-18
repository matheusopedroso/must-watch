/* Desafio do dia: mesmas perguntas para todos, uma vez por dia, sequência e texto (utils/desafioVoz.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  diaDoDesafio, estadoDeHoje, perguntasDoDia, responderDesafio, sequenciaAtual, sorteioFixo, textoDoDesafio,
} from '@/utils/desafioVoz'

const obras = (n, base) => Array.from({ length: n }, (_, i) => ({ chave: `filme:${base + i}`, titulo: `T${base + i}`, poster: `/p${base + i}`, personagem: `P${base + i}` }))
const destaques = ['A', 'B', 'C', 'D', 'E'].map((nome, i) => ({ id: 100 + i, nome, obras: obras(4, i * 10) }))

test('diaDoDesafio e sorteio fixo pela data', () => {
  assert.equal(diaDoDesafio(new Date(2026, 9, 18, 23, 59).getTime()), '2026-10-18')
  const a = sorteioFixo('x')
  const b = sorteioFixo('x')
  const seqA = [a(), a(), a()]
  assert.deepEqual(seqA, [b(), b(), b()])
  assert.ok(seqA.every((n) => n >= 0 && n < 1))
  assert.notDeepEqual(seqA, [sorteioFixo('y')(), 0, 0].slice(0, 3))
})

test('perguntasDoDia: as mesmas para todos (mesmo com o documento em outra ordem), outras no dia seguinte', () => {
  const hoje = perguntasDoDia(destaques, '2026-10-18')
  assert.equal(hoje.length, 5)
  const embaralhado = perguntasDoDia([...destaques].reverse(), '2026-10-18')
  assert.deepEqual(embaralhado.map((p) => p.obra.chave), hoje.map((p) => p.obra.chave))
  assert.deepEqual(embaralhado.map((p) => p.opcoes.map((o) => o.id)), hoje.map((p) => p.opcoes.map((o) => o.id)))
  assert.notDeepEqual(perguntasDoDia(destaques, '2026-10-19').map((p) => p.obra.chave), hoje.map((p) => p.obra.chave))
  assert.deepEqual(perguntasDoDia(destaques.slice(0, 3), '2026-10-18'), [])
})

test('uma vez por dia; a sequência conta dias seguidos e zera ao pular um dia', () => {
  let e = estadoDeHoje(null, '2026-10-17')
  for (const r of [true, true, false, true, true]) e = responderDesafio(e, r)
  assert.deepEqual(e.hoje.respostas, [true, true, false, true, true])
  assert.deepEqual(e.historico, { ultimoDia: '2026-10-17', sequencia: 1, melhor: 1, jogados: 1 })
  // responder de novo no mesmo dia não muda nada
  assert.equal(responderDesafio(e, true), e)
  // no meio do dia seguinte: continua de onde parou
  let amanha = estadoDeHoje(e, '2026-10-18')
  assert.deepEqual(amanha.hoje.respostas, [])
  amanha = responderDesafio(amanha, false)
  assert.deepEqual(estadoDeHoje(amanha, '2026-10-18').hoje.respostas, [false])
  for (let i = 0; i < 4; i++) amanha = responderDesafio(amanha, true)
  assert.equal(amanha.historico.sequencia, 2)
  assert.equal(sequenciaAtual(amanha.historico, '2026-10-19'), 2) // ainda pode jogar hoje
  assert.equal(sequenciaAtual(amanha.historico, '2026-10-20'), 0) // pulou um dia
  // virada de mês
  let fim = estadoDeHoje({ historico: { ultimoDia: '2026-10-31', sequencia: 4, melhor: 4, jogados: 4 } }, '2026-11-01')
  for (let i = 0; i < 5; i++) fim = responderDesafio(fim, true)
  assert.deepEqual(fim.historico, { ultimoDia: '2026-11-01', sequencia: 5, melhor: 5, jogados: 5 })
})

test('textoDoDesafio: quadradinhos, acertos, sequência e link', () => {
  assert.equal(
    textoDoDesafio({ dia: '2026-10-18', respostas: [true, false, true, true, true], sequencia: 3 }),
    'Desafio da voz 18/10 · Must Watch\n🟩🟥🟩🟩🟩 4/5\n🔥 3 dias seguidos\nhttps://mustwatch.com.br/jogo-da-voz',
  )
  assert.doesNotMatch(textoDoDesafio({ dia: '2026-10-18', respostas: [true], sequencia: 1 }), /seguidos/)
})
