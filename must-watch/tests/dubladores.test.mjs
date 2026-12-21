/* Lista de dubladores e ações de admin: filtros, cartão, menu e mensagens (utils/dubladores.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FILTROS_ADMIN, apareceNaLista, avisoDaWiki, avisoExcluido, confirmarExclusao, detalheDoDublador, opcoesDoDublador,
  resumoDoDublador,
} from '@/utils/dubladores'

test('apareceNaLista: público nunca vê desativado; admin filtra', () => {
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'desativados', desativado: true }), false)
  assert.equal(apareceNaLista({ ehAdmin: false, desativado: false }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'todos', desativado: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'semTmdb', semTmdb: false }), false)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'semTmdb', semTmdb: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'desativados', desativado: false }), false)
  assert.deepEqual(FILTROS_ADMIN.map((f) => f.id), ['todos', 'memoria', 'semTmdb', 'desativados', 'suspeitos', 'parecidos', 'semObras', 'comVoz', 'semVoz'])
})

test('textos do cartão', () => {
  assert.equal(detalheDoDublador({ obras: 1 }), '1 título')
  assert.equal(detalheDoDublador({ obras: 12 }), '12 títulos')
  assert.equal(resumoDoDublador({ estudios: ['A', 'B'], titulos: ['X', 'Y'] }), 'A, B — X · Y')
  assert.equal(resumoDoDublador({ estudios: [], titulos: ['X'] }), 'X')
})

test('menu: sem TMDB não sincroniza nem tem "não é dublador"; descrição diz se substitui', () => {
  const d = { id: '7', obras: 3 }
  assert.deepEqual(opcoesDoDublador(d).map((o) => o.id), ['voz', 'wiki', 'descricao', 'sincronizar', 'nao-dublador', 'excluir'])
  const local = opcoesDoDublador(d, { semTmdb: true })
  assert.deepEqual(local.map((o) => o.id), ['voz', 'wiki', 'descricao', 'sincronizar', 'excluir'])
  assert.equal(local.find((o) => o.id === 'sincronizar').desativado, true)
  assert.match(opcoesDoDublador(d, { temBiografia: true }).find((o) => o.id === 'descricao').descricao, /^Substitui/)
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
  // marcador que entrou como dublador: avisa que o ator fica "sem dublador identificado"
  assert.match(confirmarExclusao({ nome: 'Por Confirmar', total: 148, semTmdb: true }).mensagem, /^"Por Confirmar" não é uma pessoa.*148 dublagens.*"sem dublador identificado"/)
})


test('busca por personagem: a primeira voz de cada um e a linha do cartão', async () => {
  const { vozesDosPersonagens, linhaDoPersonagem, prioridadeNaBusca } = await import('@/utils/dubladores')
  const vozes = vozesDosPersonagens([
    { personagem: 'Goku', obra: { titulo: 'Dragon Ball Z' }, vozes: [{ id: 10, nome: 'A' }, { id: '11', nome: 'B' }] },
    { personagem: 'Goku (criança)', obra: { titulo: 'Dragon Ball' }, vozes: [{ id: '10', nome: 'A' }] },
    null,
  ])
  assert.deepEqual([...vozes.keys()], ['10', '11'])
  assert.equal(linhaDoPersonagem(vozes.get('10')), 'Voz de Goku · Dragon Ball Z')
  assert.equal(linhaDoPersonagem(null), '')
  assert.equal(prioridadeNaBusca({ id: '99', nome: 'Gokú Lima' }, ['goku'], vozes), 0)
  assert.equal(prioridadeNaBusca({ id: '10', nome: 'A' }, ['goku'], vozes), 1)
  assert.equal(prioridadeNaBusca({ id: '12', nome: 'C' }, ['goku'], vozes), 2)
})
