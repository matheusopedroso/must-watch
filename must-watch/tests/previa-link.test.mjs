import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { rotaDoCaminho, montarTags, injetarTags, resumir, bannerDe } = require('../functions/previaLink.js')

/* o mesmo bloco de tags do index.html publicado, encurtado */
const HTML = `<!doctype html><html><head>
<title>Must Watch</title>
<meta property="og:type" content="website">
<meta property="og:url" content="https://mustwatch-app.web.app/">
<meta property="og:title" content="Must Watch — filmes e séries com a dublagem brasileira">
<meta property="og:description" content="Descubra o que assistir.">
<meta property="og:image" content="https://mustwatch-app.web.app/og-image.png">
<meta property="og:image:alt" content="Logo do Must Watch">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:title" content="Must Watch">
<meta name="twitter:description" content="Descubra o que assistir.">
<meta name="twitter:image" content="https://mustwatch-app.web.app/og-image.png">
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
    url: 'https://mustwatch-app.web.app/titulo/filme/438631',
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
    url: 'https://mustwatch-app.web.app/titulo/filme/438631', tipo: 'video.movie',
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
