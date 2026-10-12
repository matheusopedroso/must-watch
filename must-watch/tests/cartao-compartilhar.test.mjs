import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_TAGS,
  TAMANHOS,
  codigoDoEpisodio,
  dadosDoEpisodio,
  dadosDoFilme,
  duracaoDoCartao,
  notaDoCartao,
  quebrarEmLinhas,
  tagsDoCartao,
  temCartao,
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

test('episódio e filme saem com a MESMA forma (é o que evita um segundo desenho)', () => {
  const campos = (o) => Object.keys(o).sort()
  assert.deepEqual(campos(dadosDoEpisodio(cheio)), campos(dadosDoFilme(filmeCheio)))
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
