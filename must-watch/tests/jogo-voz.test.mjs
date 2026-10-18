/* Jogo da voz: vozes válidas, a rodada, o resultado e o cartão (utils/jogoVoz.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosDoCartaoDoJogo, embaralhar, fraseDoResultado, montarRodada, podeJogar, resultadoDaRodada, vozesDoJogo } from '@/utils/jogoVoz'

// acaso previsível
const semente = (s = 1) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
const obras = (n, base) => Array.from({ length: n }, (_, i) => ({ chave: `filme:${base + i}`, titulo: `T${base + i}`, poster: `/p${base + i}`, personagem: `P${base + i}` }))
const vozes = vozesDoJogo(
  [{ id: 1, nome: 'Ana', obras: obras(3, 10) }, { id: 2, nome: 'Bia', obras: obras(3, 20) }],
  [{ id: 3, nome: 'Caio', obras: obras(3, 30) }, { id: '4', nome: 'Dani', obras: obras(3, 40) }, { id: 1, nome: 'Ana', foto: '/ana', obras: [{ chave: 'filme:10', poster: '/x', personagem: 'Repetida' }, ...obras(1, 50)] }],
)

test('vozesDoJogo: junta seguidas e destaques sem repetir voz nem obra; precisa de pôster e personagem', () => {
  assert.deepEqual(vozes.map((v) => v.id), ['1', '2', '3', '4'])
  assert.equal(vozes[0].foto, '/ana')
  assert.equal(vozes[0].obras.length, 4) // 3 + a obra 50 (a 10 repetida não entra de novo)
  const filtradas = vozesDoJogo([{ id: 9, nome: 'Sem', obras: [{ chave: 'filme:1', poster: null, personagem: 'X' }, { chave: 'filme:2', poster: '/p', personagem: ' ' }] }, { id: 8, nome: '', obras: obras(1, 1) }])
  assert.deepEqual(filtradas, [])
  assert.equal(podeJogar(vozes), true)
  assert.equal(podeJogar(vozes.slice(0, 3)), false)
})

test('montarRodada: 10 perguntas, obras sem repetir, 4 opções com a certa, voz não repete em seguida', () => {
  const rodada = montarRodada(vozes, { acaso: semente(7) })
  assert.equal(rodada.length, 10)
  assert.equal(new Set(rodada.map((r) => r.obra.chave)).size, 10)
  for (const r of rodada) {
    assert.equal(r.opcoes.length, 4)
    assert.equal(new Set(r.opcoes.map((o) => o.id)).size, 4)
    assert.ok(r.opcoes.some((o) => o.id === r.certa.id))
    // a obra é mesmo dessa voz
    assert.ok(vozes.find((v) => v.id === r.certa.id).obras.some((o) => o.chave === r.obra.chave))
  }
  for (let i = 1; i < rodada.length; i++) assert.notEqual(rodada[i].certa.id, rodada[i - 1].certa.id)
  // poucas obras: a rodada encurta em vez de repetir
  const poucas = vozesDoJogo([1, 2, 3, 4].map((id) => ({ id, nome: `V${id}`, obras: obras(1, id * 10) })))
  assert.equal(montarRodada(poucas, { acaso: semente(3) }).length, 4)
  assert.deepEqual(montarRodada(vozes.slice(0, 3)), [])
})

test('embaralhar não mexe na original e mantém os itens', () => {
  const lista = [1, 2, 3, 4, 5]
  const e = embaralhar(lista, semente(5))
  assert.deepEqual(lista, [1, 2, 3, 4, 5])
  assert.deepEqual([...e].sort(), lista)
})

test('resultado, frase e cartão', () => {
  assert.deepEqual(resultadoDaRodada([true, true, false, true, true, true, false]), { acertos: 5, total: 7, sequencia: 3 })
  assert.deepEqual(resultadoDaRodada([]), { acertos: 0, total: 0, sequencia: 0 })
  assert.match(fraseDoResultado(10, 10), /todas/)
  assert.match(fraseDoResultado(0, 10), /outra rodada/)
  const d = dadosDoCartaoDoJogo({ acertos: 7, total: 10, sequencia: 4, posteres: ['/a', '/a', null, '/b'] })
  assert.equal(d.titulo, 'Acertei 7 de 10 no Jogo da voz')
  assert.deepEqual(d.posteres, ['/a', '/b'])
  assert.deepEqual(d.numeros, [{ valor: '7/10', rotulo: 'ACERTOS' }, { valor: '4', rotulo: 'MAIOR SEQUÊNCIA' }])
  assert.equal(d.dominio, 'mustwatch.com.br')
})
