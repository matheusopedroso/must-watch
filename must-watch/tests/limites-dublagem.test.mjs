import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMITES_DUBLAGEM, avisoDosLimites, conferirLimites, gravacoesComLimite } from '../src/utils/limitesDublagem.js'

const MAX = LIMITES_DUBLAGEM.dubladores.max

const APAGAR = { apagar: true }
const ehApagar = (v) => v === APAGAR
const obras = (n, prefixo = 'o') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefixo}${i}`, {}]))

test('gravacoesComLimite: só dublagens, dubladores e atoresDublados', () => {
  const g = [['dublagens/serie:1', {}], ['indices/pessoasLocais', {}], ['dubladores/7', {}], ['atoresDublados/9', {}]]
  assert.deepEqual(gravacoesComLimite(g).map(([c]) => c), ['dublagens/serie:1', 'dubladores/7', 'atoresDublados/9'])
})

test('limites: índices de pessoa cabem no 1 MB do Firestore', () => {
  // o do dublador é compactado no domingo (~280 bytes por obra; ~370 na semana em que entra)
  assert.ok(LIMITES_DUBLAGEM.dubladores.max * 300 < 1024 * 1024 * 0.85)
  // o do ator não (~400 bytes por obra)
  assert.ok(LIMITES_DUBLAGEM.atoresDublados.max * 400 < 1024 * 1024 * 0.85)
})

test('conferirLimites: soma o que já existe com o que entra (merge) e tira o que é apagado', () => {
  const atuais = { 'dubladores/7': { nome: 'Mauro Ramos', obras: obras(MAX) } }
  // entra uma obra nova: passa do limite por 1
  const excedeu = conferirLimites([['dubladores/7', { nome: 'Mauro Ramos', obras: { nova: {} } }]], atuais, ehApagar)
  assert.deepEqual(excedeu, [{ caminho: 'dubladores/7', nome: 'Mauro Ramos', total: MAX + 1, max: MAX, rotulo: 'obras no índice do dublador' }])
  // atualiza uma que já existia: continua no limite
  assert.deepEqual(conferirLimites([['dubladores/7', { obras: { o5: {} } }]], atuais, ehApagar), [])
  // entra uma e sai outra: continua no limite
  assert.deepEqual(conferirLimites([['dubladores/7', { obras: { nova: {}, o1: APAGAR } }]], atuais, ehApagar), [])
})

test('conferirLimites: título com mais de 1000 atores (a trava de segurança da regra); documento novo; aviso', () => {
  const atores = obras(1001, 'a')
  const r = conferirLimites([['dublagens/serie:1', { chave: 'serie:1', atores }], ['atoresDublados/9', { nome: 'X', obras: { a: {} } }]], {}, ehApagar)
  assert.equal(r.length, 1)
  assert.equal(r[0].nome, 'serie:1')
  assert.equal(avisoDosLimites(r), 'Não salvou: serie:1 passaria de 1000 atores no título (1001).')
  assert.equal(avisoDosLimites([]), null)
})
