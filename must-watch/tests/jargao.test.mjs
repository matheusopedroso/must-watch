import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  JARGOES,
  entendeu,
  faixaDeAnos,
  interpretar,
  juntarParams,
  semAcentos,
  casaComLeitura,
  leituraVerificavel,
} from '@/utils/jargao'

const rotulos = (leitura) => leitura.entendido.map((e) => e.rotulo)

/* ── os dois exemplos que motivaram o dicionário ────────────────────────────── */

test('"Filme Comédia Besteirol anos 2000" vira quatro condições e nenhuma sobra', () => {
  const r = interpretar('Filme Comédia Besteirol anos 2000')
  assert.equal(r.tipo, 'filme')
  assert.deepEqual(rotulos(r).sort(), ['Anos 2000', 'Besteirol', 'Comédia', 'Filme'])
  assert.equal(r.params.with_genres, '35')
  assert.equal(r.params['primary_release_date.gte'], '2000-01-01')
  assert.equal(r.params['primary_release_date.lte'], '2009-12-31')
  assert.deepEqual(r.palavras, ['spoof', 'parody'], 'besteirol não é gênero: é palavra-chave, em inglês')
  assert.deepEqual(r.sobrou, [])
})

test('"Francês, Terror, Anos 2000, Violento" também sai inteiro', () => {
  const r = interpretar('Francês, Terror, Anos 2000, Violento')
  assert.deepEqual(rotulos(r).sort(), ['Anos 2000', 'Francês', 'Terror', 'Violento'])
  assert.equal(r.params.with_original_language, 'fr')
  assert.equal(r.params.with_genres, '27')
  assert.equal(r.params.certification, 'R|NC-17')
  assert.deepEqual(r.sobrou, [])
})

/* ── década e ano ───────────────────────────────────────────────────────────── */

test('"anos 80" é a década de 1980, não o ano 80', () => {
  assert.deepEqual(faixaDeAnos('anos 80'), { de: 1980, ate: 1989, rotulo: 'Anos 80' })
  assert.deepEqual(faixaDeAnos('anos 90'), { de: 1990, ate: 1999, rotulo: 'Anos 90' })
})

test('"anos 2000" é a década, não o ano 2000 (é assim que se fala)', () => {
  assert.deepEqual(faixaDeAnos('anos 2000'), { de: 2000, ate: 2009, rotulo: 'Anos 2000' })
  assert.deepEqual(faixaDeAnos('anos 10'), { de: 2010, ate: 2019, rotulo: 'Anos 10' })
})

test('"década de 90" é o mesmo que "anos 90"', () => {
  assert.equal(faixaDeAnos('decada de 90').de, 1990)
  assert.equal(faixaDeAnos('década de 90').de, 1990)
})

test('ano solto é só aquele ano', () => {
  assert.deepEqual(faixaDeAnos('de 2015'), { de: 2015, ate: 2015, rotulo: '2015' })
})

test('frase sem época não inventa uma', () => {
  assert.equal(faixaDeAnos('comedia besteirol'), null)
  assert.equal(faixaDeAnos(''), null)
})

test('a época de uma SÉRIE usa o campo de série do TMDB', () => {
  const r = interpretar('serie anos 90')
  assert.equal(r.params['first_air_date.gte'], '1990-01-01')
  assert.equal(r.params['primary_release_date.gte'], undefined, 'o campo de filme não vale para série')
})

/* ── o casamento do termo mais longo ────────────────────────────────────────── */

test('"comédia romântica" não é lido como "comédia" com sobra', () => {
  const r = interpretar('comedia romantica anos 2000')
  assert.ok(rotulos(r).includes('Comédia romântica'))
  assert.equal(r.params.with_genres, '35,10749')
  assert.deepEqual(r.sobrou, [])
})

test('"suspense psicológico" ganha de "suspense"', () => {
  const r = interpretar('suspense psicologico')
  assert.deepEqual(rotulos(r), ['Suspense psicológico'])
  assert.deepEqual(r.palavras, ['psychological thriller'])
})

/* ── acento, caixa e pontuação não podem atrapalhar ─────────────────────────── */

test('acento, maiúscula e vírgula dão na mesma', () => {
  const a = interpretar('FRANCÊS, TERROR!')
  const b = interpretar('frances terror')
  assert.deepEqual(rotulos(a).sort(), rotulos(b).sort())
})

test('normalizar tira acento, caixa e pontuação', () => {
  assert.equal(semAcentos('  Ficção Científica!!  '), 'ficcao cientifica')
  assert.equal(semAcentos(null), '')
})

/* ── uma linha do dicionário carrega o CONJUNTO, não só uma palavra ─────────── */

test('"sessão da tarde" não é palavra-chave: é uma época com um tipo de filme', () => {
  const r = interpretar('sessao da tarde')
  assert.deepEqual(rotulos(r), ['Sessão da tarde'])
  assert.equal(r.params.with_genres, '35|12|10751')
  assert.equal(r.params['primary_release_date.gte'], '1985-01-01')
  assert.equal(r.params['primary_release_date.lte'], '1999-12-31')
})

test('"violento" vira classificação, porque o TMDB não tem campo de violência', () => {
  const r = interpretar('violento')
  assert.equal(r.params.certification_country, 'US')
  assert.equal(r.params.certification, 'R|NC-17')
  assert.deepEqual(r.palavras, [])
})

test('jargão com palavra-chave não inventa gênero', () => {
  const r = interpretar('slasher')
  assert.equal(r.params.with_genres, undefined)
  assert.deepEqual(r.palavras, ['slasher'])
})

/* ── juntar parâmetros sem um apagar o outro ────────────────────────────────── */

test('dois gêneros na mesma frase viram OR, não substituição', () => {
  const r = interpretar('comedia terror')
  assert.equal(new Set(r.params.with_genres.split('|')).size, 2)
})

test('dois limites no mesmo campo: vale o mais restritivo', () => {
  assert.equal(juntarParams({ 'vote_average.gte': 6 }, { 'vote_average.gte': 7.5 })['vote_average.gte'], 7.5)
  assert.equal(juntarParams({ 'with_runtime.lte': 100 }, { 'with_runtime.lte': 140 })['with_runtime.lte'], 100)
})

test('o mesmo valor duas vezes não vira "27|27"', () => {
  assert.equal(juntarParams({ with_genres: '27' }, { with_genres: '27' }).with_genres, '27')
})

test('juntar não estraga o que já estava lá', () => {
  const p = juntarParams({ sort_by: 'popularity.desc' }, { with_genres: '35' })
  assert.equal(p.sort_by, 'popularity.desc')
  assert.equal(p.with_genres, '35')
})

/* ── o que sobra é o encaixe do modelo, e só isso ───────────────────────────── */

test('o que o dicionário não conhece fica em "sobrou"', () => {
  const r = interpretar('comedia tipo Superbad mas brasileira')
  assert.ok(rotulos(r).includes('Comédia'))
  assert.ok(rotulos(r).includes('Brasileiro'))
  assert.deepEqual(r.sobrou, ['superbad', 'mas'])
})

test('palavra de ligação não vira "não entendi"', () => {
  assert.deepEqual(interpretar('quero ver um filme de comedia').sobrou, [])
})

test('frase vazia não quebra e não entendeu nada', () => {
  const r = interpretar('')
  assert.deepEqual(r.entendido, [])
  assert.deepEqual(r.sobrou, [])
  assert.equal(entendeu(r), false)
  assert.equal(entendeu(interpretar(null)), false)
})

test('frase que o dicionário não conhece não vira busca sem filtro', () => {
  const r = interpretar('xpto zzz')
  assert.equal(entendeu(r), false, 'sem isto, a busca devolveria o catálogo inteiro')
  assert.deepEqual(r.sobrou, ['xpto', 'zzz'])
})

/* ── saúde do dicionário ────────────────────────────────────────────────────── */

test('todo jargão tem rótulo, termos e algum efeito', () => {
  for (const j of JARGOES) {
    assert.ok(j.rotulo, JSON.stringify(j))
    assert.ok(j.termos?.length, j.rotulo)
    assert.ok(j.palavras?.length || j.params, `${j.rotulo} não faz nada`)
  }
})

test('nenhum termo de jargão está repetido em duas entradas', () => {
  const vistos = new Map()
  for (const j of JARGOES) {
    for (const termo of j.termos) {
      const t = semAcentos(termo)
      assert.equal(vistos.has(t), false, `"${t}" está em ${vistos.get(t)} e em ${j.rotulo}`)
      vistos.set(t, j.rotulo)
    }
  }
})

test('as palavras-chave são termos em inglês, não ids (id errado falha em silêncio)', () => {
  for (const j of JARGOES) {
    for (const p of j.palavras || []) {
      assert.equal(typeof p, 'string', j.rotulo)
      assert.equal(/^\d+$/.test(p), false, `${j.rotulo}: "${p}" parece um id`)
    }
  }
})

/* ─── a frase contra o que a pessoa já salvou ──────────────────────────────── */

const salvo = (extra) => ({ chave: 'filme:1', tipo: 'filme', titulo: 'x', ano: '1984', generoIds: [27], ...extra })

test('gênero e década dá para conferir no item salvo; palavra-chave e idioma, não', () => {
  assert.equal(leituraVerificavel(interpretar('terror anos 80')), true)
  assert.equal(leituraVerificavel(interpretar('comédia romântica')), true)
  assert.equal(leituraVerificavel(interpretar('besteirol anos 2000')), false) // palavra-chave
  assert.equal(leituraVerificavel(interpretar('terror coreano')), false) // idioma
  assert.equal(leituraVerificavel(interpretar('drama aclamado')), false) // nota
  assert.equal(leituraVerificavel(interpretar('xyzabc')), false) // nada entendido
})

test('"terror anos 80": casa o terror de 1984, não o de 1994 nem a comédia de 1984', () => {
  const leitura = interpretar('terror anos 80')
  assert.equal(casaComLeitura(salvo(), leitura), true)
  assert.equal(casaComLeitura(salvo({ ano: '1994' }), leitura), false)
  assert.equal(casaComLeitura(salvo({ generoIds: [35] }), leitura), false)
  assert.equal(casaComLeitura(salvo({ ano: null }), leitura), false) // sem ano, não dá para dizer
})

test('"comédia romântica" exige os dois gêneros; dois gêneros soltos, qualquer um', () => {
  const romcom = interpretar('comédia romântica')
  assert.equal(casaComLeitura(salvo({ generoIds: [35, 10749] }), romcom), true)
  assert.equal(casaComLeitura(salvo({ generoIds: [35] }), romcom), false)
  const terrorOuComedia = interpretar('terror comédia')
  assert.equal(casaComLeitura(salvo({ generoIds: [35] }), terrorOuComedia), true)
})

test('o tipo da frase vale: "série de terror" não traz filme de terror', () => {
  assert.equal(casaComLeitura(salvo(), interpretar('série de terror')), false)
  assert.equal(casaComLeitura(salvo({ tipo: 'serie' }), interpretar('série de terror')), true)
})
