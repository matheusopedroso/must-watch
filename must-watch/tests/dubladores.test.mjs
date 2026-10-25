/* Lista de dubladores e ações de admin: filtros, cartão, menu e mensagens (utils/dubladores.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FILTROS_ADMIN, apareceNaLista, avisoDaWiki, avisoExcluido, confirmarExclusao, detalheDoDublador, opcoesDoDublador,
  ordenarDubladores, resumoDoDublador,
} from '@/utils/dubladores'

test('apareceNaLista: público nunca vê desativado; admin filtra', () => {
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'desativados', desativado: true }), false)
  assert.equal(apareceNaLista({ ehAdmin: false, desativado: false }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'todos', desativado: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'semTmdb', semTmdb: false }), false)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'semTmdb', semTmdb: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'desativados', desativado: false }), false)
  assert.deepEqual(FILTROS_ADMIN.map((f) => f.id), ['todos', 'semTmdb', 'desativados', 'suspeitos', 'parecidos'])
})

test('textos do cartão', () => {
  assert.equal(detalheDoDublador({ obras: 1 }), '1 título')
  assert.equal(detalheDoDublador({ obras: 12 }), '12 títulos')
  assert.equal(resumoDoDublador({ estudios: ['A', 'B'], titulos: ['X', 'Y'] }), 'A, B — X · Y')
  assert.equal(resumoDoDublador({ estudios: [], titulos: ['X'] }), 'X')
})

test('menu: sem TMDB não sincroniza nem tem "não é dublador"; descrição diz se substitui', () => {
  const d = { id: '7', obras: 3 }
  assert.deepEqual(opcoesDoDublador(d).map((o) => o.id), ['wiki', 'descricao', 'sincronizar', 'nao-dublador', 'excluir'])
  const local = opcoesDoDublador(d, { semTmdb: true })
  assert.deepEqual(local.map((o) => o.id), ['wiki', 'descricao', 'sincronizar', 'excluir'])
  assert.equal(local.find((o) => o.id === 'sincronizar').desativado, true)
  assert.match(opcoesDoDublador(d, { temBiografia: true })[1].descricao, /^Substitui/)
  assert.match(opcoesDoDublador(d).at(-1).descricao, /3 títulos/)
  assert.deepEqual(opcoesDoDublador(null), [])
})

test('mensagens: wiki, confirmação e aviso de exclusão', () => {
  assert.equal(avisoDaWiki('Ana', { status: 'completado', campos: ['foto', 'localNascimento', 'outro'] }), 'Ana: foto, local, outro pela wiki ✓')
  assert.equal(avisoDaWiki('Ana', { status: 'nada-novo' }), 'Ana: nada novo na wiki')
  assert.match(avisoDaWiki('Ana', { status: 'sem-pagina' }), /^Sem página "Ana"/)
  const c = confirmarExclusao({ nome: 'Ana', total: 1, semTmdb: true })
  assert.equal(c.titulo, 'Excluir Ana das dublagens?')
  assert.match(c.mensagem, /^Ele sai de 1 dublagem e do índice de dubladores, e some da busca\./)
  assert.equal(c.perigo, true)
  assert.doesNotMatch(confirmarExclusao({ nome: 'Ana', total: 2 }).mensagem, /some da busca/)
  assert.equal(avisoExcluido('Ana', 3), 'Ana excluído de 3 dublagens')
})

test('ordenarDubladores: mais títulos primeiro (empate pelo nome); A → Z; sem mexer na lista', () => {
  const lista = [{ nome: 'Bruno', obras: 3 }, { nome: 'Ana', obras: 10 }, { nome: 'Álvaro', obras: 3 }]
  assert.deepEqual(ordenarDubladores(lista).map((d) => d.nome), ['Ana', 'Álvaro', 'Bruno'])
  assert.deepEqual(ordenarDubladores(lista, 'nome').map((d) => d.nome), ['Álvaro', 'Ana', 'Bruno'])
  assert.equal(lista[0].nome, 'Bruno')
  assert.deepEqual(ordenarDubladores(undefined), [])
})
