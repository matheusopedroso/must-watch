/* Página de pessoa: TMDB + complemento, situação, abas e menu de admin (utils/pessoa.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ABAS_PESSOA, abasDaPessoa, formatarData, mesclarPessoa, opcoesAdminPessoa, rotulosDeCreditos, situacaoDaPessoa,
} from '@/utils/pessoa'

const base = { id: 31, nome: 'Tom', foto: '/tmdb.jpg', biografia: '', nascimento: '1956-07-09', falecimento: '2020-01-01', localNascimento: null }

test('mesclarPessoa: sem base não há pessoa', () => {
  assert.equal(mesclarPessoa(null, { foto: '/x.jpg' }), null)
})

test('mesclarPessoa: o TMDB prevalece e o complemento só preenche o que falta', () => {
  const p = mesclarPessoa(base, { foto: '/local.jpg', biografia: 'Bio local', localNascimento: 'Concord' })
  assert.equal(p.foto, '/tmdb.jpg')
  assert.equal(p.biografia, 'Bio local')
  assert.equal(p.localNascimento, 'Concord')
  assert.equal(p.nome, 'Tom')
})

test('mesclarPessoa: campo marcado como "Meu" ganha do TMDB', () => {
  const p = mesclarPessoa(base, { foto: '/local.jpg', sobrepor: ['foto'] })
  assert.equal(p.foto, '/local.jpg')
})

test('mesclarPessoa: situação "Meu" diferente de falecido esconde o falecimento do TMDB', () => {
  assert.equal(mesclarPessoa(base, { situacao: 'aposentado', sobrepor: ['situacao'] }).falecimento, null)
  assert.equal(mesclarPessoa(base, { situacao: 'falecido', sobrepor: ['situacao'] }).falecimento, '2020-01-01')
  assert.equal(mesclarPessoa(base, { situacao: 'aposentado' }).falecimento, '2020-01-01')
})

test('mesclarPessoa: pessoa só do app usa o nome do complemento', () => {
  const local = { id: 'mw-fulano', local: true, nome: 'Dublador' }
  assert.equal(mesclarPessoa(local, { nome: 'Fulano' }).nome, 'Fulano')
  assert.equal(mesclarPessoa(local, null).nome, 'Dublador')
  assert.equal(mesclarPessoa(base, { nome: 'Outro' }).nome, 'Tom')
})

test('situacaoDaPessoa: a ordem de prioridade', () => {
  assert.equal(situacaoDaPessoa({ falecimento: '2020' }, { situacao: 'ativo', sobrepor: ['situacao'] }), 'ativo')
  assert.equal(situacaoDaPessoa({ falecimento: '2020' }, { situacao: 'ativo' }), 'falecido')
  assert.equal(situacaoDaPessoa({}, { situacao: 'aposentado' }, { situacao: 'ativo' }), 'aposentado')
  assert.equal(situacaoDaPessoa({}, null, { situacao: 'aposentado' }), 'aposentado')
  assert.equal(situacaoDaPessoa({}, null, { falecido: true }), 'falecido')
  assert.equal(situacaoDaPessoa(null, null, null), 'ativo')
})

test('rotulosDeCreditos: o papel da página vem primeiro', () => {
  assert.deepEqual(Object.keys(rotulosDeCreditos(false)).slice(0, 2), ['atuacao', 'direcao'])
  assert.deepEqual(Object.keys(rotulosDeCreditos(true)).slice(0, 2), ['direcao', 'atuacao'])
  for (const id of Object.keys(rotulosDeCreditos(false))) assert.ok(ABAS_PESSOA.includes(id))
})

test('abasDaPessoa: só as que têm algo, dublagem logo depois de Atuação', () => {
  const abas = abasDaPessoa({
    rotulos: rotulosDeCreditos(false),
    creditos: { atuacao: [1, 2], direcao: [], roteiro: [1] },
    dublados: 3, titulos: 0, vozes: 2,
  })
  assert.deepEqual(abas.map((a) => a.id), ['atuacao', 'dublados', 'dubladores', 'roteiro'])
  assert.deepEqual(abas[0], { id: 'atuacao', rotulo: 'Atuação', total: 2 })
  assert.equal(abas[1].total, 3)
})

test('abasDaPessoa: sem Atuação, as de dublagem vão para o fim', () => {
  const abas = abasDaPessoa({ rotulos: rotulosDeCreditos(true), creditos: { direcao: [1] }, titulos: 4 })
  assert.deepEqual(abas.map((a) => a.id), ['direcao', 'titulos'])
  assert.deepEqual(abasDaPessoa({ rotulos: rotulosDeCreditos(false) }), [])
})

test('opcoesAdminPessoa: o que aparece em cada caso', () => {
  const ids = (o) => opcoesAdminPessoa(o).map((x) => x.id)
  assert.deepEqual(ids({}), ['editar', 'desativar', 'sincronizar'])
  assert.deepEqual(ids({ dublagens: 2 }), ['editar', 'desativar', 'sincronizar', 'nao-dublador', 'excluir'])
  assert.deepEqual(ids({ semTmdb: true, dublagens: 2 }), ['editar', 'desativar', 'excluir'])
  assert.equal(opcoesAdminPessoa({ desativada: true })[1].rotulo, 'Reativar nas buscas')
  assert.equal(opcoesAdminPessoa({ dublagens: 1 }).at(-1).perigo, true)
})

test('formatarData: data completa por extenso, incompleta como veio', () => {
  assert.equal(formatarData(''), '')
  assert.equal(formatarData(null), '')
  assert.equal(formatarData('1965'), '1965')
  assert.match(formatarData('1965-03-12'), /12.*mar.*1965/)
})
