import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  IDIOMAS,
  IDIOMA_PADRAO,
  REGIOES,
  REGIAO_PADRAO,
  aplicarRegiao,
  ehRegiaoPadrao,
  idiomaAtual,
  idiomaValido,
  nomeDaRegiao,
  nomeDoIdioma,
  normalizarRegiao,
  paisAtual,
  regiaoValida,
  reporRegiaoPadrao,
} from '../src/utils/regiao.js'

test('o padrão é Brasil e português', () => {
  reporRegiaoPadrao()
  assert.equal(paisAtual(), 'BR')
  assert.equal(idiomaAtual(), 'pt-BR')
  assert.equal(ehRegiaoPadrao(null), true)
})

test('aplicar troca o que as consultas vão usar', () => {
  aplicarRegiao({ pais: 'PT', idioma: 'en-US' })
  assert.equal(paisAtual(), 'PT')
  assert.equal(idiomaAtual(), 'en-US')
  assert.equal(ehRegiaoPadrao({ pais: 'PT', idioma: 'en-US' }), false)
  reporRegiaoPadrao()
})

test('região ou idioma inventado cai no padrão, sem derrubar o outro', () => {
  assert.deepEqual(normalizarRegiao({ pais: 'ZZ', idioma: 'en-US' }), { pais: REGIAO_PADRAO, idioma: 'en-US' })
  assert.deepEqual(normalizarRegiao({ pais: 'PT', idioma: 'klingon' }), { pais: 'PT', idioma: IDIOMA_PADRAO })
})

test('lixo no lugar da escolha vira o padrão inteiro', () => {
  for (const ruim of [null, undefined, 'texto', 42, [], {}]) {
    assert.deepEqual(normalizarRegiao(ruim), { pais: REGIAO_PADRAO, idioma: IDIOMA_PADRAO }, String(ruim))
  }
})

test('aplicar com lixo não deixa o app sem região', () => {
  aplicarRegiao('nada disso')
  assert.equal(paisAtual(), REGIAO_PADRAO)
  assert.equal(idiomaAtual(), IDIOMA_PADRAO)
  reporRegiaoPadrao()
})

test('as listas não têm repetidos e o padrão está nelas', () => {
  const regioes = REGIOES.map((r) => r.id)
  const idiomas = IDIOMAS.map((i) => i.id)
  assert.equal(new Set(regioes).size, regioes.length)
  assert.equal(new Set(idiomas).size, idiomas.length)
  assert.ok(regioes.includes(REGIAO_PADRAO))
  assert.ok(idiomas.includes(IDIOMA_PADRAO))
})

test('os idiomas têm o formato que o TMDB espera (xx-YY)', () => {
  for (const i of IDIOMAS) assert.match(i.id, /^[a-z]{2}-[A-Z]{2}$/, i.id)
  for (const r of REGIOES) assert.match(r.id, /^[A-Z]{2}$/, r.id)
})

test('validadores e nomes', () => {
  assert.equal(regiaoValida('BR'), true)
  assert.equal(regiaoValida('ZZ'), false)
  assert.equal(idiomaValido('en-US'), true)
  assert.equal(idiomaValido('en'), false)
  assert.equal(nomeDaRegiao('PT'), 'Portugal')
  assert.equal(nomeDoIdioma('en-US'), 'Inglês')
  assert.equal(nomeDaRegiao('ZZ'), 'ZZ', 'desconhecido volta como veio')
})
