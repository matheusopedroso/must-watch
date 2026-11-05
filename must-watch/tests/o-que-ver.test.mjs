import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RESPOSTAS_PADRAO, cabeNaIdade, combina, combinaQueroVer, limpar, parametrosIndicacoes, respostasValidas, resumoDasRespostas, sementes,
} from '@/utils/oQueVer'

const r = (extra = {}) => respostasValidas({ ...RESPOSTAS_PADRAO, ...extra })

test('respostas: o que veio guardado vira válido', () => {
  assert.deepEqual(respostasValidas({ tipo: 'xx', generos: [35, '18', 999, 35], epoca: '1990', idade: 'nada' }),
    { tipo: 'tanto', generos: [35, 18], epoca: '1990', idade: 'qualquer' })
  assert.equal(resumoDasRespostas(r()), 'Qualquer coisa boa')
  assert.equal(resumoDasRespostas(r({ tipo: 'filme', generos: [35, 18], epoca: '1990', idade: '12' })), 'Filme · Comédia, Drama · Anos 90 · Até 12 anos')
})

test('indicações: os filtros do discover, com o gênero e a data certos de cada tipo', () => {
  const f = parametrosIndicacoes(r({ generos: [28, 35], epoca: '2000', idade: 'livre' }), 'filme')
  assert.equal(f.with_genres, '28|35')
  assert.equal(f['primary_release_date.gte'], '2000-01-01')
  assert.equal(f['primary_release_date.lte'], '2009-12-31')
  assert.equal(f['certification.lte'], 'L')
  const s = parametrosIndicacoes(r({ generos: [28, 12], epoca: '2000', idade: '12' }), 'serie')
  assert.equal(s.with_genres, '10759') // ação e aventura viram um só na série
  assert.equal(s['first_air_date.gte'], '2000-01-01')
  assert.equal(s['certification.lte'], undefined) // na série, a idade é conferida depois
})

test('combina: tipo, época e gênero (para as recomendações)', () => {
  const filme = { chave: 'filme:1', tipo: 'filme', ano: '1994', generoIds: [80, 18] }
  assert.ok(combina(filme, r()))
  assert.ok(combina(filme, r({ tipo: 'filme', epoca: '1990', generos: [80] })))
  assert.ok(!combina(filme, r({ tipo: 'serie' })))
  assert.ok(!combina(filme, r({ epoca: '2010' })))
  assert.ok(!combina(filme, r({ generos: [35] })))
  assert.ok(combina({ chave: 'serie:2', tipo: 'serie', ano: '2015', generoIds: [10765] }, r({ generos: [27] }))) // terror → Sci-Fi & Fantasy
  assert.ok(combinaQueroVer({ chave: 'filme:3', tipo: 'filme', ano: '2012', genero: 'Comédia' }, r({ generos: [35], epoca: '2010' })))
  assert.ok(!combinaQueroVer({ chave: 'filme:3', tipo: 'filme', ano: '2012', genero: 'Drama' }, r({ generos: [35] })))
})

test('classificação: a do Brasil ou a americana; sem saber, fica de fora com filtro', () => {
  assert.ok(cabeNaIdade('L', 0))
  assert.ok(cabeNaIdade('12', 12))
  assert.ok(!cabeNaIdade('14', 12))
  assert.ok(cabeNaIdade('PG', 10))
  assert.ok(!cabeNaIdade('TV-MA', 16))
  assert.ok(!cabeNaIdade(null, 12))
  assert.ok(cabeNaIdade(null, null)) // sem filtro: tudo
})

test('sementes: o último que você viu (se gostou) e o de maior nota', () => {
  const h = [
    { chave: 'filme:1', tipo: 'filme', id: 1, notaUsuario: 2 }, // não gostou: não vira semente
    { chave: 'serie:2', tipo: 'serie', id: 2 },
    { chave: 'filme:3', tipo: 'filme', id: 3, notaUsuario: 4 },
    { chave: 'filme:4', tipo: 'filme', id: 4, notaUsuario: 5 },
  ]
  const s = sementes(h, r())
  assert.equal(s.porque.chave, 'serie:2')
  assert.equal(s.parecido.chave, 'filme:4')
  const filmes = sementes(h, r({ tipo: 'filme' }))
  assert.equal(filmes.porque.chave, 'filme:3')
  assert.equal(filmes.parecido.chave, 'filme:4')
  assert.deepEqual(sementes([], r()), { porque: null, parecido: null })
})

test('limpar: sem vistos, sem repetir entre seções, só com pôster', () => {
  const ja = new Set()
  const a = limpar([{ chave: 'x', poster: 'p' }, { chave: 'v', poster: 'p' }, { chave: 'y' }], { vistos: new Set(['v']), ja })
  assert.deepEqual(a.map((m) => m.chave), ['x'])
  assert.deepEqual(limpar([{ chave: 'x', poster: 'p' }, { chave: 'z', poster: 'p' }], { ja }).map((m) => m.chave), ['z'])
})
