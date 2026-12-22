/* Foco do app: organizar, dublagem ou os dois (utils/foco.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FOCOS, FOCO_PADRAO, abaInicialDoTitulo, avisoDoFoco, distribuicaoDoFoco, focoEscolhido, focoPorId, focoValido, homeDoFoco, passosDoFoco,
} from '@/utils/foco'
import { SECOES_INICIO, secoesOrdenadas } from '@/utils/secoesInicio'

test('focos: três, com rótulo, texto curto, descrição e ícone; desconhecido vira "os dois"', () => {
  assert.deepEqual(FOCOS.map((f) => f.id), ['organizar', 'dublagem', 'ambos'])
  for (const f of FOCOS) assert.ok(f.curto && f.rotulo && f.descricao && f.icone, f.id)
  assert.equal(FOCO_PADRAO, 'ambos')
  assert.equal(focoValido('dublagem'), 'dublagem')
  assert.equal(focoValido('xyz'), 'ambos')
  assert.equal(focoValido(undefined), 'ambos')
  assert.equal(focoPorId('nada').id, 'ambos')
})

test('homeDoFoco: cada foco cobre todas as seções do app, sem repetir', () => {
  const ids = SECOES_INICIO.map((s) => s.id).sort()
  for (const foco of ['organizar', 'dublagem']) {
    const { ordem } = homeDoFoco(foco)
    assert.deepEqual([...ordem].sort(), ids, foco)
  }
  assert.deepEqual(homeDoFoco('ambos').ordem, [])
})

test('homeDoFoco: dublagem primeiro / continuar primeiro, mantendo o que a pessoa desligou e as listas', () => {
  const home = { ordem: ['gratis', 'lista:abc', 'hoje', 'lista:def'], ocultas: ['pluto'], listas: ['abc', 'def'] }
  const dub = homeDoFoco('dublagem', home)
  assert.equal(dub.ordem[0], 'dublagem')
  assert.deepEqual(dub.ordem.slice(-2), ['lista:abc', 'lista:def'])
  assert.deepEqual(dub.ocultas, ['pluto'])
  assert.deepEqual(dub.listas, ['abc', 'def'])
  assert.equal(homeDoFoco('organizar', home).ordem[0], 'continuar')
  // os dois: volta à ordem padrão, com as listas no fim
  assert.deepEqual(homeDoFoco('ambos', home).ordem, ['lista:abc', 'lista:def'])
  // não mexe no objeto original
  assert.deepEqual(home.ordem, ['gratis', 'lista:abc', 'hoje', 'lista:def'])
})

test('homeDoFoco: a Início ordenada mostra a dublagem em cima para quem veio pela dublagem', () => {
  const secoes = secoesOrdenadas(homeDoFoco('dublagem'), [])
  assert.equal(secoes[0].id, 'dublagem')
  const organizar = secoesOrdenadas(homeDoFoco('organizar'), [])
  assert.equal(organizar.at(-1).id, 'dublagem')
})

test('aba inicial do título e passos das boas-vindas pelo foco', () => {
  assert.equal(abaInicialDoTitulo('dublagem'), 'elenco')
  assert.equal(abaInicialDoTitulo('dublagem', { comDubladores: true }), 'dubladores')
  assert.equal(abaInicialDoTitulo('organizar', { comDubladores: true }), 'detalhes')
  assert.equal(abaInicialDoTitulo('organizar'), 'detalhes')
  assert.equal(abaInicialDoTitulo(undefined), 'detalhes')
  assert.deepEqual(passosDoFoco('dublagem'), ['historico', 'vozes', 'streamings'])
  assert.deepEqual(passosDoFoco('ambos'), ['streamings', 'historico', 'vozes'])
  for (const f of FOCOS) assert.ok(avisoDoFoco(f.id))
})

test('focoEscolhido: o que vai para a conta ("" = ainda não escolheu)', () => {
  assert.equal(focoEscolhido('dublagem'), 'dublagem')
  assert.equal(focoEscolhido('ambos'), 'ambos')
  assert.equal(focoEscolhido(''), '')
  assert.equal(focoEscolhido('xyz'), '')
  // sem escolha, o app age como "os dois"
  assert.equal(abaInicialDoTitulo(''), 'detalhes')
  assert.deepEqual(passosDoFoco(''), passosDoFoco('ambos'))
})

test('distribuicaoDoFoco: fatia entre quem escolheu; sem escolha à parte', () => {
  const r = distribuicaoDoFoco({ organizar: 3, dublagem: 6, ambos: 1, semEscolha: 5 })
  assert.deepEqual(r.linhas.map((l) => [l.id, l.n, l.pct]), [['organizar', 3, 30], ['dublagem', 6, 60], ['ambos', 1, 10]])
  assert.equal(r.escolheram, 10)
  assert.equal(r.semEscolha, 5)
  assert.equal(r.total, 15)
  const vazio = distribuicaoDoFoco({})
  assert.equal(vazio.escolheram, 0)
  assert.ok(vazio.linhas.every((l) => l.pct === 0))
  assert.equal(distribuicaoDoFoco({ dublagem: -2, ambos: 'x' }).escolheram, 0)
})
