import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assistidosRecentes, formatarHoras, numerosDoPerfil, sequenciaAtual, tituloDoBanner } from '../src/utils/numerosPerfil.js'

const dia = (d, h = 20) => new Date(2026, 9, d, h).getTime() // outubro de 2026, hora local
const HOJE = dia(25, 10)

test('sequência atual: conta até hoje, ou até ontem se hoje ainda não teve nada', () => {
  assert.equal(sequenciaAtual([dia(25), dia(24), dia(23), dia(20)], HOJE), 3)
  assert.equal(sequenciaAtual([dia(24), dia(23)], HOJE), 2, 'sem nada hoje, ainda vale')
  assert.equal(sequenciaAtual([dia(22), dia(21)], HOJE), 0, 'parou anteontem: zerou')
  assert.equal(sequenciaAtual([dia(25, 9), dia(25, 22)], HOJE), 1, 'duas no mesmo dia contam um')
  assert.equal(sequenciaAtual([], HOJE), 0)
  assert.equal(sequenciaAtual([null, 0], HOJE), 0)
})

test('números: filmes, séries, episódios, minutos estimados e a sequência com episódios', () => {
  const itens = [
    { chave: 'filme:1', tipo: 'filme', quando: dia(25) },
    { chave: 'filme:2', tipo: 'filme', quando: null },
    { chave: 'serie:3', tipo: 'serie', quando: null },
  ]
  const episodios = { 'serie:3:s1e1': { quando: dia(24) }, 'serie:3:s1e2': dia(23) }
  assert.deepEqual(numerosDoPerfil({ itens, episodios }, HOJE), {
    filmes: 2, series: 1, episodios: 2, minutos: 2 * 110 + 2 * 42, sequencia: 3,
  })
  assert.deepEqual(numerosDoPerfil({}, HOJE), { filmes: 0, series: 0, episodios: 0, minutos: 0, sequencia: 0 })
})

test('horas: arredondadas e com separador de milhar', () => {
  assert.equal(formatarHoras(0), '0 h')
  assert.equal(formatarHoras(89), '1 h')
  assert.equal(formatarHoras(72300), '1.205 h')
})

test('recentes: com data primeiro (mais nova antes), depois os sem data pelo marcado mais novo', () => {
  const itens = [
    { chave: 'a', quando: null, atualizadoEm: 5 },
    { chave: 'b', quando: dia(20) },
    { chave: 'c', ultimaAssistidaEm: dia(24) },
    { chave: 'd', quando: null, atualizadoEm: 9 },
    { quando: dia(25) }, // sem chave: fora
  ]
  assert.deepEqual(assistidosRecentes(itens).map((i) => i.chave), ['c', 'b', 'd', 'a'])
  assert.deepEqual(assistidosRecentes(itens, 2).map((i) => i.chave), ['c', 'b'])
})

test('banner: filme da vida, série da vida, senão o último assistido com código', () => {
  const recentes = [{ chave: 'x' }, { tipo: 'serie', id: 7, fundo: '/c.jpg' }]
  assert.deepEqual(tituloDoBanner({ filmeDaVida: { chave: 'filme:1', tipo: 'filme', id: 1 } }, recentes), { tipo: 'filme', id: 1, fundo: null })
  assert.deepEqual(tituloDoBanner({ serieDaVida: { chave: 'serie:2', tipo: 'serie', id: 2 } }, recentes), { tipo: 'serie', id: 2, fundo: null })
  assert.deepEqual(tituloDoBanner({}, recentes), { tipo: 'serie', id: 7, fundo: '/c.jpg' })
  // com as listas (Editar perfil): o 1º filme da vida
  assert.deepEqual(tituloDoBanner({ filmes: [{ chave: 'filme:3', tipo: 'filme', id: 3 }, { chave: 'filme:4', tipo: 'filme', id: 4 }] }, recentes), { tipo: 'filme', id: 3, fundo: null })
  assert.equal(tituloDoBanner(null, []), null)
})
