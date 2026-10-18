/* Pergunta de satisfação: quando perguntar, a resposta e o NPS (utils/satisfacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { adiar, categoria, devePerguntar, registrarUso, responder, respostaValida, resumoSatisfacao } from '@/utils/satisfacao'

const DIA = 86_400_000
const inicio = new Date(2026, 9, 1, 10).getTime()

test('registrarUso: conta um dia por dia, mesmo abrindo várias vezes', () => {
  let uso = registrarUso(null, inicio)
  assert.deepEqual(uso, { desde: inicio, dias: 1, ultimoDia: new Date(inicio).toDateString() })
  uso = registrarUso(uso, inicio + 3600_000)
  assert.equal(uso.dias, 1)
  uso = registrarUso(uso, inicio + DIA)
  assert.equal(uso.dias, 2)
  assert.equal(uso.desde, inicio)
})

test('devePerguntar: 7 dias de casa e 3 dias de uso; adiar segura 14 dias, 3 vezes no máximo', () => {
  const uso = { desde: inicio, dias: 3 }
  assert.equal(devePerguntar({ uso, agora: inicio + 6 * DIA }), false)
  assert.equal(devePerguntar({ uso: { ...uso, dias: 2 }, agora: inicio + 8 * DIA }), false)
  assert.equal(devePerguntar({ uso, agora: inicio + 7 * DIA }), true)
  assert.equal(devePerguntar({ uso: null, agora: inicio + 30 * DIA }), false)

  let p = adiar(null, inicio + 7 * DIA)
  assert.equal(devePerguntar({ uso, pergunta: p, agora: inicio + 10 * DIA }), false)
  assert.equal(devePerguntar({ uso, pergunta: p, agora: inicio + 21 * DIA }), true)
  p = adiar(adiar(p, inicio + 21 * DIA), inicio + 35 * DIA)
  assert.equal(p.adiamentos, 3)
  assert.equal(devePerguntar({ uso, pergunta: p, agora: inicio + 90 * DIA }), false)
  assert.equal(devePerguntar({ uso, pergunta: responder(null, inicio), agora: inicio + 90 * DIA }), false)
})

test('respostaValida: nota inteira de 0 a 10; comentário limpo e cortado', () => {
  assert.deepEqual(respostaValida({ nota: 9, comentario: '  muito   bom ', foco: 'dublagem' }), { nota: 9, comentario: 'muito bom', foco: 'dublagem' })
  assert.equal(respostaValida({ nota: 0 }).nota, 0)
  for (const nota of [null, '', 11, -1, 7.5, 'x', undefined]) assert.equal(respostaValida({ nota }), null, String(nota))
  assert.equal(respostaValida({ nota: 5, comentario: 'a'.repeat(900) }).comentario.length, 500)
})

test('resumoSatisfacao: NPS, média, quantos por nota e comentários mais recentes primeiro', () => {
  assert.deepEqual([categoria(10), categoria(9), categoria(8), categoria(7), categoria(6), categoria(0)], ['promotor', 'promotor', 'neutro', 'neutro', 'detrator', 'detrator'])
  const r = resumoSatisfacao([
    { nota: 10, comentario: 'amo', em: 2 }, { nota: 9, em: 3 }, { nota: 8, comentario: 'falta x', em: 5 },
    { nota: 3, comentario: 'lento', em: 1 }, { nota: 12 }, null,
  ])
  assert.equal(r.total, 4)
  assert.deepEqual([r.promotores, r.neutros, r.detratores], [2, 1, 1])
  assert.equal(r.nps, 25) // 50% − 25%
  assert.equal(r.media, 7.5)
  assert.equal(r.porNota[10], 1)
  assert.deepEqual(r.comentarios.map((c) => c.comentario), ['falta x', 'amo', 'lento'])
  assert.equal(resumoSatisfacao([]).nps, null)
})

test('regras: só a própria pessoa grava a sua resposta, com nota de 0 a 10; só o admin lê', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /satisfacao/{uid}'), regras.indexOf('match /pedidosConvite'))
  assert.match(bloco, /allow read: if isAdmin\(\);/)
  assert.match(bloco, /request\.auth\.uid == uid/)
  assert.match(bloco, /nota >= 0 && request\.resource\.data\.nota <= 10/)
  assert.doesNotMatch(bloco, /allow delete/)
})
