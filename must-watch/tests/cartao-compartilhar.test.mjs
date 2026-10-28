import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_TAGS,
  TAMANHOS,
  codigoDoEpisodio,
  dadosDaSerie,
  dadosDaTemporada,
  dadosDoEpisodio,
  dadosDoFilme,
  duracaoDoCartao,
  mediaDasNotas,
  notaDoCartao,
  notasDosEpisodios,
  progressoDoCartao,
  quebrarEmLinhas,
  tagsDoCartao,
  temCartao,
  textoDaMedia,
} from '@/utils/cartaoCompartilhar'

/* régua de mentira: cada letra mede 10 (no navegador quem mede é o canvas) */
const regua = (texto) => texto.length * 10

test('o código do episódio sai com zero à esquerda', () => {
  assert.equal(codigoDoEpisodio(1, 3), 'T01 · E03')
  assert.equal(codigoDoEpisodio(12, 104), 'T12 · E104')
})

test('episódio sem temporada ou número não inventa código', () => {
  assert.equal(codigoDoEpisodio(0, 3), '')
  assert.equal(codigoDoEpisodio(1, 0), '')
  assert.equal(codigoDoEpisodio(null, null), '')
  assert.equal(codigoDoEpisodio('x', 'y'), '')
})

test('nota: zero É uma nota; "não avaliei" não é', () => {
  assert.equal(notaDoCartao({ nota: 0 }), 0)
  assert.equal(notaDoCartao({ nota: 8 }), 8)
  assert.equal(notaDoCartao({ nota: 10 }), 10)
  assert.equal(notaDoCartao({ nota: null }), null)
  assert.equal(notaDoCartao({}), null)
  assert.equal(notaDoCartao(null), null)
  assert.equal(notaDoCartao({ nota: 7.5 }), null, 'a avaliação do app é inteira')
  assert.equal(notaDoCartao({ nota: 11 }), null)
})

test('tags: no máximo três, sem repetir e sem vazio', () => {
  assert.deepEqual(tagsDoCartao([' Chorei ', 'chorei', '', '  ', 'Melhor episódio', 'Tenso', 'Sobra']),
    ['Chorei', 'Melhor episódio', 'Tenso'])
  assert.deepEqual(tagsDoCartao(null), [])
  assert.deepEqual(tagsDoCartao('texto solto'), [])
  assert.equal(MAX_TAGS, 3)
})

test('texto: quebra onde cabe', () => {
  assert.deepEqual(quebrarEmLinhas('abc def', 100, regua), ['abc def'])
  assert.deepEqual(quebrarEmLinhas('abc def', 50, regua), ['abc', 'def'])
})

test('texto: passando do limite de linhas, a última termina em reticências', () => {
  const linhas = quebrarEmLinhas('um dois tres quatro cinco', 50, regua, 2)
  assert.equal(linhas.length, 2)
  assert.ok(linhas[1].endsWith('…'), linhas.join(' | '))
  assert.ok(regua(linhas[1]) <= 50, 'as reticências também precisam caber')
})

test('texto: palavra sozinha maior que a linha é cortada, não estoura o cartão', () => {
  const linhas = quebrarEmLinhas('Supercalifragilistico', 50, regua, 3)
  assert.ok(linhas.every((l) => regua(l) <= 50), linhas.join(' | '))
})

test('texto: espaço sobrando e entrada vazia não viram linha', () => {
  assert.deepEqual(quebrarEmLinhas('  a   b  ', 100, regua), ['a b'])
  assert.deepEqual(quebrarEmLinhas('', 100, regua), [])
  assert.deepEqual(quebrarEmLinhas(null, 100, regua), [])
  assert.deepEqual(quebrarEmLinhas('abc', 0, regua), [])
})

const cheio = {
  serie: { nome: 'Lanterns' },
  episodio: { nome: 'OutKast', imagem: '/cena.jpg' },
  temporada: 1,
  numero: 3,
  avaliacao: { nota: 8, tags: ['Chorei', 'Tenso'] },
  dublagem: { dublador: 'César Marchetti', foto: '/dub.jpg', personagem: 'John Stewart' },
  perfil: { nome: 'Nico', sobrenome: 'Silva' },
  cor: '#e9b649',
}

test('o cartão junta o que a pessoa fez, não só o que o TMDB tem', () => {
  const d = dadosDoEpisodio(cheio)
  assert.equal(d.selo, 'Lanterns')
  assert.equal(d.linha, 'T01 · E03')
  assert.equal(d.titulo, 'OutKast')
  assert.equal(d.cena, '/cena.jpg')
  assert.equal(d.nota, 8)
  assert.deepEqual(d.tags, ['Chorei', 'Tenso'])
  assert.deepEqual(d.dublador, { nome: 'César Marchetti', foto: '/dub.jpg', personagem: 'John Stewart' })
  assert.equal(d.pessoa, 'Nico Silva')
  assert.equal(d.cor, '#e9b649')
})

test('sem nota, sem tags e sem dublador ainda é cartão', () => {
  const d = dadosDoEpisodio({ serie: { nome: 'Lanterns' }, episodio: { nome: 'OutKast' }, temporada: 1, numero: 3 })
  assert.equal(d.nota, null)
  assert.deepEqual(d.tags, [])
  assert.equal(d.dublador, null)
  assert.equal(d.pessoa, null)
  assert.equal(temCartao(d), true)
})

test('sem cena, cai no fundo da série', () => {
  const d = dadosDoEpisodio({ ...cheio, episodio: { nome: 'OutKast' }, serie: { nome: 'Lanterns', fundo: '/fundo.jpg' } })
  assert.equal(d.cena, '/fundo.jpg')
})

test('dublador sem nome não vira cartaz vazio', () => {
  assert.equal(dadosDoEpisodio({ ...cheio, dublagem: { foto: '/x.jpg' } }).dublador, null)
  assert.equal(dadosDoEpisodio({ ...cheio, dublagem: null }).dublador, null)
})

test('sem o texto grande não há o que postar', () => {
  assert.equal(temCartao(dadosDoEpisodio({})), false)
  assert.equal(temCartao(dadosDoFilme({})), false)
  assert.equal(temCartao(null), false)
})

/* ── filme: o MESMO cartão, com outros três textos ───────────────────── */

const filmeCheio = {
  filme: {
    titulo: 'O Senhor dos Anéis: A Sociedade do Anel',
    ano: '2001', duracao: 178, generos: ['Aventura', 'Fantasia'], fundo: '/fundo.jpg',
  },
  avaliacao: { nota: 10, tags: ['Clássico'] },
  dublagem: { dublador: 'Guilherme Briggs', foto: '/d.jpg', personagem: 'Gandalf' },
  perfil: { nome: 'Nico' },
  cor: '#e9b649',
}

test('filme: o selo é o gênero e a linha é ano e duração', () => {
  const d = dadosDoFilme(filmeCheio)
  assert.equal(d.selo, 'Aventura')
  assert.equal(d.linha, '2001 · 2h 58min')
  assert.equal(d.titulo, 'O Senhor dos Anéis: A Sociedade do Anel')
  assert.equal(d.cena, '/fundo.jpg')
  assert.equal(d.nota, 10)
  assert.deepEqual(d.tags, ['Clássico'])
  assert.equal(d.dublador.nome, 'Guilherme Briggs')
  assert.equal(temCartao(d), true)
})

test('filme sem gênero cai em "Filme", e sem duração mostra só o ano', () => {
  const d = dadosDoFilme({ filme: { titulo: 'Sem nada', ano: '1999' } })
  assert.equal(d.selo, 'Filme')
  assert.equal(d.linha, '1999')
  assert.equal(temCartao(d), true)
})

test('filme sem ano e sem duração ainda tem selo, então ainda é cartão', () => {
  const d = dadosDoFilme({ filme: { titulo: 'Só o nome' } })
  assert.equal(d.linha, null)
  assert.equal(temCartao(d), true)
})

/* ── temporada e série: o mesmo cartão, com média e progresso no lugar da nota ───── */

const temporadaCheia = {
  serie: { titulo: 'Lanterns', fundo: '/fundo.jpg', elenco: [] },
  temporada: { nome: 'Temporada 2', estreia: '2015-04-10', episodios: 10 },
  numero: 2,
  episodios: 10,
  progresso: { vistos: 7, lancados: 10 },
  notas: [8, 9, 10],
  dublagem: { dublador: 'César Marchetti', foto: '/d.jpg', personagem: 'John Stewart' },
  perfil: { nome: 'Nico' },
  cor: '#e9b649',
}

test('temporada: o selo é a série e a linha é ano e nº de episódios', () => {
  const d = dadosDaTemporada(temporadaCheia)
  assert.equal(d.selo, 'Lanterns')
  assert.equal(d.linha, '2015 · 10 episódios')
  assert.equal(d.titulo, 'Temporada 2')
  assert.equal(d.cena, '/fundo.jpg')
  assert.equal(temCartao(d), true)
})

test('temporada: no lugar da nota vai a média, no lugar das tags vai o progresso', () => {
  const d = dadosDaTemporada(temporadaCheia)
  assert.equal(d.nota, null, 'ninguém avalia uma temporada num ponto')
  assert.deepEqual(d.tags, [])
  assert.deepEqual(d.media, { media: 9, quantos: 3 })
  assert.equal(d.progresso.texto, '7 de 10 episódios')
  assert.equal(d.progresso.pct, 70)
  assert.equal(d.progresso.completo, false)
})

test('temporada sem nome no TMDB não fica sem o texto grande', () => {
  const d = dadosDaTemporada({ serie: { titulo: 'X' }, numero: 4, episodios: 6 })
  assert.equal(d.titulo, 'Temporada 4')
  assert.equal(d.linha, '6 episódios')
  assert.equal(temCartao(d), true)
})

test('série: o selo é o gênero e a linha é ano e temporadas', () => {
  const d = dadosDaSerie({
    serie: { titulo: 'Lanterns', ano: '2014', temporadas: 4, generos: ['Drama'], fundo: '/f.jpg' },
    progresso: { vistos: 42, lancados: 42 },
    notas: [7, 8],
  })
  assert.equal(d.selo, 'Drama')
  assert.equal(d.linha, '2014 · 4 temporadas')
  assert.equal(d.titulo, 'Lanterns')
  assert.equal(d.progresso.completo, true, 'tudo visto: o cartão diz "em dia"')
  assert.equal(d.progresso.pct, 100)
  assert.deepEqual(d.media, { media: 7.5, quantos: 2 })
})

test('série sem gênero cai em "Série"', () => {
  assert.equal(dadosDaSerie({ serie: { titulo: 'Só o nome' } }).selo, 'Série')
  assert.equal(dadosDaSerie({}).selo, null)
})

test('série de uma temporada fala no singular', () => {
  assert.equal(dadosDaSerie({ serie: { titulo: 'X', ano: '2020', temporadas: 1 } }).linha, '2020 · 1 temporada')
})

test('quem não marcou nem avaliou nada ainda tem cartão — só sem os blocos', () => {
  const d = dadosDaTemporada({ serie: { titulo: 'X' }, numero: 1, episodios: 8 })
  assert.equal(d.media, null)
  assert.equal(d.progresso, null, 'sem episódio lançado não há barra a desenhar')
  assert.equal(temCartao(d), true)
})

test('média: arredonda numa casa e o texto sai com vírgula', () => {
  assert.deepEqual(mediaDasNotas([8, 9]), { media: 8.5, quantos: 2 })
  assert.deepEqual(mediaDasNotas([8, 8, 9]), { media: 8.3, quantos: 3 })
  assert.deepEqual(mediaDasNotas([10, 10]), { media: 10, quantos: 2 })
  assert.equal(textoDaMedia(8.5), '8,5')
  assert.equal(textoDaMedia(10), '10', 'inteiro não ganha decimal de enfeite')
  assert.equal(textoDaMedia(null), '')
})

test('média: nota que não existe não entra na conta', () => {
  assert.equal(mediaDasNotas([]), null)
  assert.equal(mediaDasNotas(null), null)
  assert.equal(mediaDasNotas(['8', null, 11, 7.5]), null)
  assert.deepEqual(mediaDasNotas([0, 10]), { media: 5, quantos: 2 }, 'zero É uma nota')
})

test('progresso: mais vistos que lançados não passa de 100%', () => {
  const p = progressoDoCartao({ vistos: 12, lancados: 10 })
  assert.equal(p.vistos, 10)
  assert.equal(p.pct, 100)
  assert.equal(p.texto, '10 de 10 episódios')
})

test('progresso: temporada de um episódio fala no singular', () => {
  assert.equal(progressoDoCartao({ vistos: 1, lancados: 1 }).texto, '1 de 1 episódio')
})

test('progresso: sem nada lançado não há progresso', () => {
  assert.equal(progressoDoCartao({ vistos: 0, lancados: 0 }), null)
  assert.equal(progressoDoCartao(null), null)
  assert.equal(progressoDoCartao({ vistos: 3 }), null)
})

const avaliacoesSalvas = {
  'serie:1399:s1e1': { nota: 8 },
  'serie:1399:s1e2': { nota: 10 },
  'serie:1399:s2e1': { nota: 6 },
  'serie:1399:s21e1': { nota: 1 },      // T21: não é da temporada 2
  'serie:1399': { nota: 9 },            // a nota da série em si não é nota de episódio
  'filme:550': { nota: 4 },
  'serie:1399:s1e9': { nota: null },    // marcou tags, não deu nota
}

test('notas: a temporada 2 não pega os episódios da 21', () => {
  assert.deepEqual(notasDosEpisodios(avaliacoesSalvas, 'serie:1399:s2e').sort(), [6])
})

test('notas: a série pega todos os episódios dela e nada mais', () => {
  assert.deepEqual(notasDosEpisodios(avaliacoesSalvas, 'serie:1399:s').sort((a, b) => a - b), [1, 6, 8, 10])
})

test('notas: sem prefixo não sai nada (senão a série inteira viraria média de tudo)', () => {
  assert.deepEqual(notasDosEpisodios(avaliacoesSalvas, ''), [])
  assert.deepEqual(notasDosEpisodios(null, 'serie:1399:s'), [])
})

test('os quatro cartões saem com a MESMA forma (é o que evita um segundo desenho)', () => {
  const campos = (o) => Object.keys(o).sort()
  const esperado = campos(dadosDoEpisodio(cheio))
  assert.deepEqual(campos(dadosDoFilme(filmeCheio)), esperado)
  assert.deepEqual(campos(dadosDaTemporada(temporadaCheia)), esperado)
  assert.deepEqual(campos(dadosDaSerie({ serie: { titulo: 'X' } })), esperado)
})

test('episódio e filme não ganham média nem progresso', () => {
  for (const d of [dadosDoEpisodio(cheio), dadosDoFilme(filmeCheio)]) {
    assert.equal(d.media, null)
    assert.equal(d.progresso, null)
  }
})

test('duração: horas e minutos como na ficha do título', () => {
  assert.equal(duracaoDoCartao(178), '2h 58min')
  assert.equal(duracaoDoCartao(120), '2h')
  assert.equal(duracaoDoCartao(48), '48min')
  assert.equal(duracaoDoCartao(0), '')
  assert.equal(duracaoDoCartao(null), '')
  assert.equal(duracaoDoCartao('x'), '')
})

test('episódio sem nome no TMDB não fica sem o texto grande', () => {
  const d = dadosDoEpisodio({ serie: { nome: 'X' }, temporada: 2, numero: 7 })
  assert.equal(d.titulo, 'Episódio 7')
  assert.equal(temCartao(d), true)
})

test('o formato cabe no feed sem corte e no story com folga', () => {
  const { largura, altura } = TAMANHOS.cartao
  assert.equal(largura / altura, 4 / 5, '4:5 é o mais alto que o feed aceita inteiro')
  assert.ok(altura < largura * 16 / 9, 'mais baixo que o story: entra centralizado, sem esticar')
})

/* ── a altura acompanha o conteúdo, entre o quadrado e o 4:5 ─────────── */
const { alturaDoCartao } = await import('@/services/cartaoImagem')

test('cartão cheio vai até 4:5 e não passa', () => {
  assert.equal(alturaDoCartao(2000, 1080), 1350)
  assert.equal(alturaDoCartao(1350, 1080), 1350)
})

test('cartão enxuto não fica mais baixo que o quadrado', () => {
  // era o buraco embaixo: episódio sem nota, sem tags e sem dublador num cartão 4:5 fixo
  assert.equal(alturaDoCartao(800, 1080), 1080)
  assert.equal(alturaDoCartao(0, 1080), 1080)
})

test('no meio, segue o conteúdo', () => {
  assert.equal(alturaDoCartao(1200, 1080), 1200)
})

test('toda altura possível é aceita inteira no feed', () => {
  for (const conteudo of [500, 1100, 1200, 1349, 5000]) {
    const a = alturaDoCartao(conteudo, 1080)
    assert.ok(a >= 1080 && a <= 1350, `${conteudo} → ${a}`)
  }
})

/* ─── as partes que as três telas do cartão repetiam ─────────────────────────── */
import { dublagemDoCartao, dubladoresDaTemporada, nomeDeArquivo } from '../src/utils/cartaoCompartilhar.js'

test('nome do arquivo: tira o acento (sem cortar a letra), sem espaço, partes vazias somem, nada vira o nome do app', () => {
  assert.equal(nomeDeArquivo('Breaking Bad', 't2e5'), 'breaking-bad-t2e5')
  assert.equal(nomeDeArquivo('A Casa do Dragão', '2ª temporada'), 'a-casa-do-dragao-2a-temporada')
  assert.equal(nomeDeArquivo('', null), 'must-watch')
})

test('dubladores da temporada: os marcados nela e os sem marca; nenhum marcado, todos', () => {
  const todos = [{ nome: 'A', temporadas: [1] }, { nome: 'B', temporadas: [2] }, { nome: 'C' }]
  assert.deepEqual(dubladoresDaTemporada(todos, 2).map((d) => d.nome), ['B', 'C'])
  const soDaPrimeira = [{ nome: 'A', temporadas: [1] }]
  assert.deepEqual(dubladoresDaTemporada(soDaPrimeira, 3).map((d) => d.nome), ['A'])
  assert.deepEqual(dubladoresDaTemporada(null, 1), [])
})

test('dublador do cartão: o primeiro conhecido entre os 3 primeiros do elenco', () => {
  const elenco = [{ id: 1, personagem: 'P1' }, { id: 2, personagem: 'P2' }, { id: 3, personagem: 'P3' }, { id: 4, personagem: 'P4' }]
  const dubs = { 2: [{ nome: 'Dub 2', foto: '/d2.jpg' }], 4: [{ nome: 'Dub 4' }] }
  const de = (p) => dubs[p.id] || []
  assert.deepEqual(dublagemDoCartao(elenco, de, (d) => `local${d.foto}`), { dublador: 'Dub 2', foto: 'local/d2.jpg', personagem: 'P2' })
  assert.equal(dublagemDoCartao(elenco.slice(2, 3), de), null) // o 4º não conta
  assert.equal(dublagemDoCartao(null, de), null)
})

test('ancorarEmbaixo: sobrando altura, desenha de novo com a folga e devolve a do conteúdo', async () => {
  const { ancorarEmbaixo } = await import('@/services/cartaoImagem')
  const folgas = []
  const desenhar = (folga) => { folgas.push(folga); return 900 + folga }
  assert.equal(ancorarEmbaixo(1080, desenhar), 900)
  assert.deepEqual(folgas, [0, 180])
  folgas.length = 0
  assert.equal(ancorarEmbaixo(1080, (f) => { folgas.push(f); return 1300 }), 1300)
  assert.deepEqual(folgas, [0]) // o conteúdo já passa da altura: uma passada só
})
