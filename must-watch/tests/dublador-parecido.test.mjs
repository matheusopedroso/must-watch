import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dubladorDoApp, duplicadosParecidos, nomesParecidos } from '@/utils/dubladorParecido'

const LISTA = [
  { id: '123', nome: 'Mauro Ramos', obras: 1000 },
  { id: 'mw-mauro-ramos', nome: 'Mauro Ramos', obras: 3 },
  { id: 'mw-mauro-rams', nome: 'Mauro Rams', obras: 1 },
  { id: '77', nome: 'Márcio Simões', obras: 760 },
  { id: 'mw-marcia-simoes', nome: 'Márcia Simões', obras: 4 },
  { id: '88', nome: 'Raquel Marinho', obras: 300 },
  { id: '99', nome: 'Ana Sá', obras: 10 },
]

test('nomesParecidos: igual, uma letra trocada, a mais ou a menos; acento não conta', () => {
  assert.equal(nomesParecidos('Mauro Ramos', 'mauro ramos'), true)
  assert.equal(nomesParecidos('Mauro Ramos', 'Mauro Rams'), true)
  assert.equal(nomesParecidos('Raquel Marinho', 'Raquel Marinhoo'), true)
  assert.equal(nomesParecidos('Raquel Marinho', 'Raquel Maronho'), true)
  assert.equal(nomesParecidos('Márcio Simões', 'Marcio Simoes'), true)
  assert.equal(nomesParecidos('Mauro Ramos', 'Mauro Ramoss Silva'), false)
})

test('nomesParecidos: travas — nome curto, gênero (a/o no fim da palavra)', () => {
  assert.equal(nomesParecidos('Ana Sá', 'Ana Só'), false) // menos de 8 letras
  assert.equal(nomesParecidos('Márcio Simões', 'Márcia Simões'), false)
  assert.equal(nomesParecidos('Fernando Lopes', 'Fernanda Lopes'), false)
  assert.equal(nomesParecidos('Mauro Ramos', 'Maura Ramos'), false)
})

test('dubladorDoApp: nome igual ganha de parecido; entre iguais, o que tem mais títulos; desativado nunca', () => {
  assert.equal(dubladorDoApp('Mauro Ramos', LISTA).id, '123')
  assert.equal(dubladorDoApp('Mauro Ramo', LISTA).id, '123')
  assert.equal(dubladorDoApp('Raquel Marinhoo', LISTA).id, '88')
  assert.equal(dubladorDoApp('Márcia Simões', LISTA).id, 'mw-marcia-simoes') // a dela, não a do Márcio
  assert.equal(dubladorDoApp('Fulano de Tal', LISTA), null)
  assert.equal(dubladorDoApp('Mauro Ramos', LISTA, (id) => id === '123').id, 'mw-mauro-ramos')
})

test('duplicadosParecidos: cada um aponta para o parecido com mais títulos', () => {
  const alvos = duplicadosParecidos(LISTA)
  assert.equal(alvos.get('mw-mauro-ramos').id, '123')
  assert.equal(alvos.get('mw-mauro-rams').id, '123')
  assert.equal(alvos.has('123'), false)
  assert.equal(alvos.has('mw-marcia-simoes'), false)
})

test('tela de Dubladores: filtro "Parecidos", opção "Juntar com…" no ⋮ e o resumo', async () => {
  const { FILTROS_ADMIN, apareceNaLista, opcoesDoDublador, resumoDoParecido } = await import('@/utils/dubladores')
  assert.ok(FILTROS_ADMIN.some((f) => f.id === 'parecidos'))
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'parecidos', parecido: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'parecidos', parecido: false }), false)
  const alvo = { id: '123', nome: 'Mauro Ramos', obras: 1000 }
  const opcoes = opcoesDoDublador({ id: 'mw-mauro-rams', nome: 'Mauro Rams', obras: 2, estudios: [], titulos: [] }, { semTmdb: true, juntarCom: alvo })
  assert.equal(opcoes[0].id, 'juntar')
  assert.equal(opcoes[0].rotulo, 'Juntar com Mauro Ramos')
  assert.equal(opcoesDoDublador({ id: '1', nome: 'X', obras: 1 }).some((o) => o.id === 'juntar'), false)
  assert.equal(resumoDoParecido(alvo), 'Parecido com Mauro Ramos (1.000 títulos)')
})

test('duplicadosDeNomeIgual: só os pares de nome igual são seguros para juntar de uma vez', async () => {
  const { duplicadosDeNomeIgual } = await import('@/utils/dubladorParecido')
  const alvos = duplicadosParecidos(LISTA)
  const seguros = duplicadosDeNomeIgual(LISTA, alvos)
  assert.deepEqual(seguros.map((p) => [p.dublador.id, p.alvo.id]), [['mw-mauro-ramos', '123']]) // "Mauro Rams" fica de fora
})
