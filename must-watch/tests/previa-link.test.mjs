import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { rotaDoCaminho, montarTags, injetarTags, resumir, bannerDe, dadosDaRota, descricaoDaVoz, urlDaPrevia } = require('../functions/previaLink.js')

/* o mesmo bloco de tags do index.html publicado, encurtado */
const HTML = `<!doctype html><html><head>
<title>Must Watch</title>
<meta property="og:type" content="website">
<meta property="og:url" content="https://mustwatch.com.br/">
<meta property="og:title" content="Must Watch — filmes e séries com a dublagem brasileira">
<meta property="og:description" content="Descubra o que assistir.">
<meta property="og:image" content="https://mustwatch.com.br/og-image.png">
<meta property="og:image:alt" content="Logo do Must Watch">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:title" content="Must Watch">
<meta name="twitter:description" content="Descubra o que assistir.">
<meta name="twitter:image" content="https://mustwatch.com.br/og-image.png">
<meta name="description" content="Descubra filmes e séries.">
</head><body><div id="app"></div></body></html>`

test('rota: reconhece as páginas que valem prévia', () => {
  assert.deepEqual(rotaDoCaminho('/titulo/filme/438631'), { tipo: 'titulo', midia: 'filme', id: 438631 })
  assert.deepEqual(rotaDoCaminho('/titulo/serie/110492'), { tipo: 'titulo', midia: 'serie', id: 110492 })
  assert.deepEqual(rotaDoCaminho('/episodio/110492/2/7'), { tipo: 'episodio', id: 110492, temporada: 2, episodio: 7 })
  assert.deepEqual(rotaDoCaminho('/serie/110492/temporada/2'), { tipo: 'temporada', id: 110492, temporada: 2 })
  assert.deepEqual(rotaDoCaminho('/ator/287'), { tipo: 'pessoa', papel: 'ator', id: 287 })
  assert.deepEqual(rotaDoCaminho('/diretor/525'), { tipo: 'pessoa', papel: 'diretor', id: 525 })
  assert.deepEqual(rotaDoCaminho('/lista/abc_123'), { tipo: 'lista', id: 'abc_123' })
})

test('rota: barra final e query não atrapalham', () => {
  assert.deepEqual(rotaDoCaminho('/titulo/filme/27205/'), { tipo: 'titulo', midia: 'filme', id: 27205 })
  assert.deepEqual(rotaDoCaminho('/titulo/filme/27205?aba=elenco'), { tipo: 'titulo', midia: 'filme', id: 27205 })
})

test('rota: o que não é página de conteúdo devolve null (segue sem prévia)', () => {
  for (const caminho of ['/', '/listas', '/ajustes', '/titulo/jogo/1', '/titulo/filme/abc', '/episodio/1/2', '/ator/', '/lista/../etc']) {
    assert.equal(rotaDoCaminho(caminho), null, caminho)
  }
})

test('tags: sem dados, cai no cartão padrão do app', () => {
  const t = montarTags({})
  assert.match(t.titulo, /^Must Watch/)
  assert.match(t.imagem, /og-image\.png$/)
})

test('tags: com dados, o nome vem na frente e a imagem é o banner', () => {
  const t = montarTags({
    titulo: 'Duna (2021)',
    descricao: 'Paul Atreides vai até o planeta mais perigoso do universo.',
    imagem: bannerDe('/abc.jpg'),
    url: 'https://mustwatch.com.br/titulo/filme/438631',
    tipo: 'video.movie',
  })
  assert.equal(t.titulo, 'Duna (2021) — Must Watch')
  assert.equal(t.imagem, 'https://image.tmdb.org/t/p/w1280/abc.jpg')
  assert.equal(t.tipo, 'video.movie')
})

test('resumo: corta no espaço e marca com reticências', () => {
  const longo = 'palavra '.repeat(60)
  const r = resumir(longo)
  assert.ok(r.length <= 201, `ficou com ${r.length}`)
  assert.ok(r.endsWith('…'))
  assert.ok(!r.endsWith(' …'), 'não corta no meio deixando espaço solto')
  assert.equal(resumir('curto'), 'curto', 'texto curto passa inteiro')
  assert.equal(resumir(null), '')
})

test('injeção: troca o conteúdo das tags que já existem, sem duplicar', () => {
  const html = injetarTags(HTML, montarTags({
    titulo: 'Duna (2021)', descricao: 'Paul Atreides.', imagem: bannerDe('/b.jpg'),
    url: 'https://mustwatch.com.br/titulo/filme/438631', tipo: 'video.movie',
  }))

  assert.match(html, /<meta property="og:title" content="Duna \(2021\) — Must Watch">/)
  assert.match(html, /<meta property="og:image" content="https:\/\/image\.tmdb\.org\/t\/p\/w1280\/b\.jpg">/)
  assert.match(html, /<meta name="twitter:image" content="https:\/\/image\.tmdb\.org[^"]+">/)
  assert.match(html, /<title>Duna \(2021\) — Must Watch<\/title>/)
  // duas og:title na mesma página = cada rede escolhe uma
  assert.equal(html.match(/property="og:title"/g).length, 1)
  assert.equal(html.match(/name="twitter:image"/g).length, 1)
  // o alt falava do logo; com o banner ele mentiria
  assert.ok(!html.includes('Logo do Must Watch'))
  // e o app continua inteiro
  assert.ok(html.includes('<div id="app"></div>'))
})

test('injeção: aspas e sinais no título não quebram o HTML', () => {
  const html = injetarTags(HTML, montarTags({ titulo: 'Tom & Jerry: "O Filme" <2021>', descricao: 'a & b' }))
  assert.ok(html.includes('Tom &amp; Jerry: &quot;O Filme&quot; &lt;2021&gt; — Must Watch'))
  assert.ok(!/content="[^"]*"[^">]*"/.test(html), 'nenhuma aspas solta dentro de um atributo')
})

test('injeção: as medidas acompanham a imagem que entrou', () => {
  const comBanner = injetarTags(HTML, montarTags({ titulo: 'Duna', imagem: bannerDe('/b.jpg') }))
  assert.match(comBanner, /og:image:width" content="1280"/)
  assert.match(comBanner, /og:image:height" content="720"/)

  // sem imagem própria, continua o og-image.png do app e as medidas dele
  const padrao = injetarTags(HTML, montarTags({}))
  assert.match(padrao, /og:image:width" content="1200"/)
  assert.match(padrao, /og:image:height" content="630"/)
})

test('rota: dublador só do app (mw-…) também tem prévia', () => {
  assert.deepEqual(rotaDoCaminho('/ator/mw-glauco-marques'), { tipo: 'pessoa', papel: 'ator', id: 'mw-glauco-marques' })
  assert.equal(rotaDoCaminho('/diretor/mw-fulano'), null)
  assert.equal(rotaDoCaminho('/ator/mw-<script>'), null)
})

test('voz: o texto da prévia sai dos personagens no app (os mais novos primeiro, sem repetir)', () => {
  const obras = {
    a: { chave: 'serie:1', titulo: 'Bob Esponja', ano: '2025', personagem: 'Lula Molusco' },
    b: { chave: 'serie:2', titulo: 'One Piece', ano: '2023', personagem: 'Zoro' },
    c: { chave: 'serie:2', titulo: 'One Piece', ano: '2023', personagem: 'Zoro' },
    d: { chave: 'filme:3', titulo: 'Pokémon', ano: '2019', personagem: 'Ash' },
    e: { chave: 'filme:4', titulo: 'Outro', ano: '2010', personagem: 'Fulano' },
    f: { chave: 'filme:5', titulo: 'Sem papel', ano: '2026', personagem: '' },
  }
  assert.equal(descricaoDaVoz(obras), 'Voz brasileira de Lula Molusco (Bob Esponja), Zoro (One Piece) e Ash (Pokémon), e de mais 1 personagem. Veja todos no Must Watch.')
  assert.equal(descricaoDaVoz({ a: obras.b }), 'Voz brasileira de Zoro (One Piece). Veja todos no Must Watch.')
  assert.equal(descricaoDaVoz({}), null)
  assert.equal(descricaoDaVoz(null), null)
})

test('voz: a imagem própria (1200x630) entra no lugar da foto; sem ela, segue a foto do TMDB', async () => {
  const banco = (doc) => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: Boolean(doc), data: () => doc }) }) }) })
  const voz = { nome: 'Glauco Marques', obras: { a: { chave: 'serie:1', titulo: 'Bob Esponja', ano: '2025', personagem: 'Lula Molusco' } } }
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ name: 'Glauco Marques', biography: '', profile_path: '/foto.jpg' }) })
  try {
    const url = urlDaPrevia('mw.appspot.com', 'previas/ator/3208328.jpg', 99)
    assert.equal(url, 'https://firebasestorage.googleapis.com/v0/b/mw.appspot.com/o/previas%2Fator%2F3208328.jpg?alt=media&v=99')
    const com = await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 3208328 }, { chaveTmdb: 'x', db: banco(voz), previaPropria: async () => ({ url }) })
    assert.equal(com.imagem, url)
    assert.match(com.descricao, /^Voz brasileira de Lula Molusco \(Bob Esponja\)/)
    const tags = montarTags({ ...com, url: 'https://mustwatch.com.br/ator/3208328' })
    assert.deepEqual([tags.largura, tags.altura], [1200, 630])
    const sem = await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 3208328 }, { chaveTmdb: 'x', db: banco(voz) })
    assert.match(sem.imagem, /w780\/foto\.jpg$/)
    assert.deepEqual([montarTags(sem).largura, montarTags(sem).altura], [780, 1170])
    // só do app: sem TMDB, o nome vem do índice
    const local = await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 'mw-fulano' }, { chaveTmdb: 'x', db: banco({ nome: 'Fulano', obras: {} }) })
    assert.equal(local.titulo, 'Fulano')
    assert.equal(local.imagem, '')
  } finally {
    globalThis.fetch = fetchOriginal
  }
})
