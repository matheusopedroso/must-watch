import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { rotaDoCaminho, montarTags, injetarTags, resumir, bannerDe, dadosDaRota, descricaoDaVoz, urlDaPrevia, ROBOS_BARRADOS, roboBarrado, ehDeOutroSite } = require('../functions/previaLink.js')

/* o mesmo bloco de tags do index.html publicado, encurtado */
const HTML = `<!doctype html><html><head>
<title>Must Watch</title>
<meta property="og:type" content="website">
<meta property="og:url" content="https://mustwatch.com.br/">
<meta property="og:title" content="Must Watch — filmes e séries com a dublagem brasileira">
<meta property="og:description" content="Descubra o que assistir.">
<meta property="og:image" content="https://mustwatch.com.br/og-image.jpg">
<meta property="og:image:alt" content="Logo do Must Watch">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:title" content="Must Watch">
<meta name="twitter:description" content="Descubra o que assistir.">
<meta name="twitter:image" content="https://mustwatch.com.br/og-image.jpg">
<meta name="description" content="Descubra filmes e séries.">
</head><body><div id="app"></div></body></html>`

test('rota: reconhece as páginas que valem prévia', () => {
  assert.deepEqual(rotaDoCaminho('/titulo/filme/438631'), { tipo: 'titulo', midia: 'filme', id: 438631 })
  assert.deepEqual(rotaDoCaminho('/titulo/serie/110492'), { tipo: 'titulo', midia: 'serie', id: 110492 })
  // a página do elenco completo (/titulo/…/elenco): a mesma prévia do título
  assert.deepEqual(rotaDoCaminho('/titulo/filme/438631/elenco'), { tipo: 'titulo', midia: 'filme', id: 438631 })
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
  assert.match(t.imagem, /og-image\.jpg$/)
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

  // sem imagem própria, continua o og-image.jpg do app e as medidas dele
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

test('ator dublado no app: "Quem dubla X no Brasil?" no título, na descrição e no HTML', async () => {
  const dublado = { obras: { 'filme:13': { chave: 'filme:13', titulo: 'Forrest Gump', lista: [{ id: 10, nome: 'Marco Ribeiro' }] } } }
  const banco = { collection: (c) => ({ doc: () => ({ get: async () => (c === 'atoresDublados' ? { exists: true, data: () => dublado } : { exists: false }) }) }) }
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ name: 'Tom Hanks', biography: 'Ator.', profile_path: '/t.jpg' }) })
  try {
    const dados = await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 31 }, { chaveTmdb: 'x', db: banco, previaPropria: async () => null })
    assert.equal(dados.tituloPagina, 'Quem dubla Tom Hanks no Brasil? Dubladores e filmes | Must Watch')
    assert.match(dados.descricaoPagina, /^Quem dubla Tom Hanks no Brasil: Marco Ribeiro \(1 título\)/)
    assert.match(dados.conteudo, /Quem dubla Tom Hanks no Brasil<\/h2>.*<a href="\/ator\/10">Marco Ribeiro<\/a> — 1 título/s)
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

/* ─────────────── Google (SEO) ─────────────── */

test('SEO: o HTML do título sai com o <title> de busca, o canônico e os dados estruturados', async () => {
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    title: 'Duna', release_date: '2021-09-15', overview: 'Paul Atreides.', backdrop_path: '/b.jpg', poster_path: '/p.jpg',
    genres: [{ name: 'Ficção científica' }],
    credits: { cast: [{ id: 1, name: 'Timothée Chalamet' }], crew: [{ id: 2, name: 'Denis Villeneuve', job: 'Director' }, { id: 3, name: 'Outro', job: 'Writer' }] },
  }) })
  try {
    const dados = await dadosDaRota({ tipo: 'titulo', midia: 'filme', id: 438631 }, { chaveTmdb: 'x', db: null })
    const html = injetarTags(HTML, montarTags({ ...dados, url: 'https://mustwatch.com.br/titulo/filme/438631?aba=elenco' }))
    assert.match(html, /<title>Duna \(2021\): dubladores, elenco e onde assistir \| Must Watch<\/title>/)
    // a prévia das redes continua com o título curto
    assert.match(html, /og:title" content="Duna \(2021\) — Must Watch"/)
    assert.match(html, /<link rel="canonical" href="https:\/\/mustwatch\.com\.br\/titulo\/filme\/438631" data-must-watch-canonical>/)
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json" data-must-watch-schema>(.*?)<\/script>/)[1])
    const obra = ld['@graph'][0]
    assert.equal(obra['@type'], 'Movie')
    assert.equal(obra.director.length, 1)
    assert.equal(obra.actor[0].name, 'Timothée Chalamet')
    assert.ok(html.indexOf('data-must-watch-schema') < html.indexOf('</head>'))
    // o conteúdo da página dentro do #app, com o elenco e a direção como links
    // o topo (a mesma cena do app) é a primeira pintura; a abertura do logo não cobre (com-ssr)
    assert.match(html, /<div id="app" class="com-ssr"><header class="ssr-topo-titulo"><picture><source media="\(min-width: 561px\)"[^>]*><img class="ssr-cena" src="https:\/\/image\.tmdb\.org\/t\/p\/w780\/b\.jpg"[^>]*fetchpriority="high"/)
    assert.match(html, /<\/header><div class="ssr">/)
    assert.match(html, /<h1>Duna<\/h1><p class="ssr-meta">2021 · Ficção científica<\/p>/)
    assert.match(html, /<a href="\/diretor\/2">Denis Villeneuve<\/a>/)
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

test('SEO: "</script>" num texto do TMDB não fecha o script dos dados estruturados', () => {
  const html = injetarTags(HTML, montarTags({ titulo: 'X', esquema: { description: 'a </script><b>' } }))
  assert.equal(html.match(/<\/script>/g).length, 1)
  assert.ok(html.includes('\\u003c/script>'))
})

test('SEO: TMDB diz que não existe → { status 404 } no erro (a função responde 404 com noindex)', async () => {
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) })
  try {
    await assert.rejects(dadosDaRota({ tipo: 'titulo', midia: 'filme', id: 1 }, { chaveTmdb: 'x', db: null }), (erro) => erro.status === 404)
    // ator que não existe no TMDB e não é voz do app
    const banco = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) }
    assert.deepEqual(await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 99 }, { chaveTmdb: 'x', db: banco }), { naoExiste: true })
    const html = injetarTags(HTML, { ...montarTags({}), robots: 'noindex,follow' })
    assert.ok(!html.includes('rel="canonical"'), 'página que não existe não tem canônico')
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

test('SEO: página do estúdio', async () => {
  assert.deepEqual(rotaDoCaminho('/estudio/delart'), { tipo: 'estudio', id: 'delart' })
  assert.equal(rotaDoCaminho('/estudio/../x'), null)
  const partes = { get: async () => ({ docs: [{ data: () => ({ obras: { 'filme:1': { titulo: 'Shrek', ano: '2001' } }, dubladores: {} }) }] }) }
  const banco = { collection: (c) => ({ doc: () => ({
    get: async () => (c === 'estudiosObras' ? { exists: true, data: () => ({ nome: 'Delart' }) } : { exists: false }),
    collection: () => partes,
  }) }) }
  const dados = await dadosDaRota({ tipo: 'estudio', id: 'delart' }, { chaveTmdb: 'x', db: banco })
  assert.match(dados.conteudo, /<a href="\/titulo\/filme\/1">Shrek<\/a>/)
  assert.equal(dados.tituloPagina, 'Delart: estúdio de dublagem, títulos e dubladores | Must Watch')
  assert.equal(dados.esquema['@graph'][0]['@type'], 'Organization')
  // 1 título só: página fina, fora do Google (o Search Console marcava como soft 404)
  assert.equal(dados.robots, 'noindex,follow')
  // nem cadastro nem resumo: 404
  const vazio = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }), collection: () => ({ get: async () => ({ docs: [] }) }) }) }) }
  assert.deepEqual(await dadosDaRota({ tipo: 'estudio', id: 'ingles' }, { chaveTmdb: 'x', db: vazio }), { naoExiste: true })
})

test('SEO: estúdio com 3+ títulos entra no Google', async () => {
  const obras = { 'filme:1': { titulo: 'A' }, 'filme:2': { titulo: 'B' }, 'serie:3': { titulo: 'C' } }
  const banco = { collection: (c) => ({ doc: () => ({
    get: async () => (c === 'estudios' ? { exists: true, data: () => ({ nome: 'Unidub' }) } : { exists: false }),
    collection: () => ({ get: async () => ({ docs: [{ data: () => ({ obras, dubladores: { 1: { nome: 'X' } } }) }] }) }),
  }) }) }
  const dados = await dadosDaRota({ tipo: 'estudio', id: 'unidub' }, { chaveTmdb: 'x', db: banco })
  assert.equal(dados.robots, 'index,follow')
})

test('prévia: franquia do TMDB com os números da página, em ordem, e o HTML do Google', async () => {
  assert.deepEqual(rotaDoCaminho('/franquia/1241'), { tipo: 'franquia', id: 1241 })
  assert.deepEqual(rotaDoCaminho('/colecao/terror-80'), { tipo: 'colecao', id: 'terror-80' })
  assert.equal(rotaDoCaminho('/colecao/catalogo'), null) // o índice não é página
  assert.equal(rotaDoCaminho('/colecao/../x'), null)
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    name: 'Harry Potter: Coleção', overview: '', backdrop_path: '/hp.jpg',
    parts: [
      { id: 2, title: 'Câmara Secreta', release_date: '2002-11-03', poster_path: '/2.jpg', vote_average: 7.7, vote_count: 900 },
      { id: 1, title: 'Pedra Filosofal', release_date: '2001-11-16', poster_path: '/1.jpg', vote_average: 7.9, vote_count: 900 },
      { id: 9, title: 'Sem pôster', release_date: '2003-01-01', poster_path: null },
    ],
  }) })
  try {
    const dados = await dadosDaRota({ tipo: 'franquia', id: 1241 }, { chaveTmdb: 'x', db: null })
    assert.equal(dados.titulo, 'Harry Potter')
    assert.equal(dados.descricao, '2 filmes · 2001 – 2002 · nota média 7,8')
    assert.equal(dados.imagem, 'https://image.tmdb.org/t/p/w1280/hp.jpg')
    assert.equal(dados.tituloPagina, 'Harry Potter: a franquia completa, em ordem, e quem dubla | Must Watch')
    assert.match(dados.conteudo, /<ol><li><a href="\/titulo\/filme\/1">Pedra Filosofal<\/a> \(2001\)/)
    const lista = dados.esquema['@graph'][0]
    assert.equal(lista['@type'], 'ItemList')
    assert.equal(lista.itemListElement[0].url, 'https://mustwatch.com.br/titulo/filme/1')
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

test('prévia: coleção do Must Watch (1 leitura) e a que não existe vira 404', async () => {
  const doc = {
    nome: 'Terror dos anos 80', tipo: 'tema', descricao: 'Clássicos de VHS.', fundo: '/t.jpg', numerada: false,
    titulos: [{ chave: 'filme:694', titulo: 'O Iluminado', ano: '1980', data: '1980-05-23', nota: 8.2, votos: 9000 }, { chave: 'serie:5', titulo: 'Série', ano: '1985', nota: 7 }],
  }
  const banco = (existe) => ({ collection: (c) => ({ doc: (id) => ({
    get: async () => (existe && c === 'colecoes' && id === 'terror-80' ? { exists: true, data: () => doc } : { exists: false }),
  }) }) })
  const dados = await dadosDaRota({ tipo: 'colecao', id: 'terror-80' }, { chaveTmdb: 'x', db: banco(true) })
  assert.equal(dados.descricao, '2 títulos · 1980 – 1985 · nota média 7,6 — Clássicos de VHS.')
  assert.equal(dados.tituloPagina, 'Terror dos anos 80: a coleção completa e quem dubla | Must Watch')
  assert.match(dados.conteudo, /Coleção · 2 títulos/)
  assert.match(dados.conteudo, /<ul><li><a href="\/titulo\/filme\/694">/)
  assert.deepEqual(await dadosDaRota({ tipo: 'colecao', id: 'terror-80' }, { chaveTmdb: 'x', db: banco(false) }), { naoExiste: true })
})

test('robôs barrados: os de coleta e SEO levam 403; Google, Bing e prévias de link passam', async () => {
  const { readFileSync } = await import('node:fs')
  // o Amazonbot como ele chega (com "Chrome/119" no meio)
  assert.equal(roboBarrado('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot) Chrome/119.0.6045.214 Safari/537.36'), true)
  assert.equal(roboBarrado('Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)'), true)
  // o indexador da Meta (busca da Meta AI) vem com cara de Chrome; a prévia de link do WhatsApp/Facebook é o facebookexternalhit, que passa
  assert.equal(roboBarrado('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/web-crawlers))'), true)
  assert.equal(roboBarrado('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'), false)
  for (const ua of [
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
    'WhatsApp/2.23.20.0', 'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36',
    '', undefined,
  ]) assert.equal(roboBarrado(ua), false, String(ua))
  // a mesma lista no robots.txt, num grupo com Disallow: /
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')
  const grupo = robots.slice(0, robots.indexOf('User-agent: *'))
  for (const nome of ROBOS_BARRADOS) assert.match(grupo, new RegExp(`^User-agent: ${nome}$`, 'm'), nome)
  assert.match(grupo, /Disallow: \/\n/)
})

test('episódio e temporada: nome em português só "Episódio N" usa o inglês (src/utils/nomeEpisodio.js)', async () => {
  const fetchOriginal = globalThis.fetch
  const pedidos = []
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    pedidos.push(`${u.pathname}|${u.searchParams.get('language')}`)
    const en = u.searchParams.get('language') === 'en-US'
    if (u.pathname.endsWith('/episode/3')) return { ok: true, json: async () => ({ name: en ? 'The Return' : 'Episódio 3', overview: en ? 'In English.' : '' }) }
    if (u.pathname.endsWith('/season/2')) {
      return { ok: true, json: async () => ({ episodes: [{ episode_number: 1, name: 'O Começo' }, { episode_number: 2, name: en ? 'The Middle' : 'Episódio 2' }] }) }
    }
    return { ok: true, json: async () => ({ name: 'Série', overview: 'Sinopse da série.' }) }
  }
  try {
    const ep = await dadosDaRota({ tipo: 'episodio', id: 1, temporada: 2, episodio: 3 }, { chaveTmdb: 'x', db: null })
    assert.equal(ep.titulo, 'Série · T2 E3 · The Return')
    assert.equal(ep.descricao, 'In English.')
    const temp = await dadosDaRota({ tipo: 'temporada', id: 1, temporada: 2 }, { chaveTmdb: 'x', db: null })
    assert.match(temp.conteudo, /2\. The Middle/)
    assert.match(temp.conteudo, /1\. O Começo/)
    // com nome e sinopse em português, nenhuma consulta em inglês
    pedidos.length = 0
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ name: 'Nome', overview: 'Sinopse.', episodes: [{ episode_number: 1, name: 'Nome' }] }) })
    await dadosDaRota({ tipo: 'episodio', id: 1, temporada: 2, episodio: 3 }, { chaveTmdb: 'x', db: null })
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

test('especial: a rota, a cena e o texto; rascunho e agendada ficam com a prévia padrão', async () => {
  assert.deepEqual(rotaDoCaminho('/especial/natal-dublado'), { tipo: 'especial', id: 'natal-dublado' })
  assert.equal(rotaDoCaminho('/especial/Natal!'), null)
  const banco = (doc) => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: Boolean(doc), data: () => doc }) }) }) })
  const especial = {
    titulo: 'Natal dublado', subtitulo: 'Os clássicos de fim de ano com as vozes de sempre', publicada: true, publicarEm: null,
    fundo: null, secoes: [{ tipo: 'titulos', titulos: [{ chave: 'filme:1', poster: '/p.jpg' }, { chave: 'filme:2', fundo: '/cena.jpg' }] }],
  }
  const d = await dadosDaRota({ tipo: 'especial', id: 'natal-dublado' }, { chaveTmdb: 'x', db: banco(especial) })
  assert.equal(d.titulo, 'Natal dublado')
  assert.ok(d.imagem.endsWith('/w1280/cena.jpg'), 'sem cena escolhida: a do 1º título com cena')
  assert.match(d.descricao, /clássicos de fim de ano/)
  const comCena = await dadosDaRota({ tipo: 'especial', id: 'x' }, { chaveTmdb: 'x', db: banco({ ...especial, fundo: '/escolhida.jpg' }) })
  assert.ok(comCena.imagem.endsWith('/w1280/escolhida.jpg'), 'a cena escolhida no Admin vence')
  assert.equal(await dadosDaRota({ tipo: 'especial', id: 'x' }, { chaveTmdb: 'x', db: banco({ ...especial, publicada: false }) }), null)
  assert.equal(await dadosDaRota({ tipo: 'especial', id: 'x' }, { chaveTmdb: 'x', db: banco({ ...especial, publicarEm: Date.now() + 86400000 }) }), null)
  assert.equal(await dadosDaRota({ tipo: 'especial', id: 'x' }, { chaveTmdb: 'x', db: banco(null) }), null)
})

test('personagem: a rota, o conteúdo no HTML e o 404 do slug que não existe', async () => {
  assert.deepEqual(rotaDoCaminho('/personagem/filme/603/neo'), { tipo: 'personagem', midia: 'filme', id: 603, slug: 'neo' })
  assert.equal(rotaDoCaminho('/personagem/filme/603/'), null)
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ title: 'Matrix', release_date: '1999-03-30', backdrop_path: '/b.jpg', credits: { cast: [{ id: 6384, name: 'Keanu Reeves', character: 'Neo' }, { id: 2975, name: 'Laurence Fishburne', character: 'Morpheus' }], crew: [] } }) })
  const atores = {
    6384: { lista: [{ nome: 'Guilherme Briggs', id: 1, estudio: 'Delart' }, { nome: 'Por identificar' }] },
    2975: { lista: [{ nome: 'Márcio Simões', id: 2 }] },
    'mw-ator-local': { lista: [{ nome: 'Fulano' }], nome: 'Ator Local', personagem: 'Oráculo' },
  }
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ atores }) }) }) }) }
  try {
    const dados = await dadosDaRota({ tipo: 'personagem', midia: 'filme', id: 603, slug: 'neo' }, { chaveTmdb: 'k', db })
    assert.equal(dados.tituloPagina, 'Neo em Matrix: quem dubla no Brasil | Must Watch')
    assert.match(dados.descricaoPagina, /A voz brasileira de Neo em Matrix: Guilherme Briggs\./)
    assert.match(dados.conteudo, /<h1>Neo<\/h1>/)
    assert.match(dados.conteudo, /href="\/ator\/1">Guilherme Briggs<\/a> — <a href="\/estudio\/delart">Delart<\/a>/)
    assert.ok(!dados.conteudo.includes('Por identificar'))
    assert.match(dados.conteudo, /href="\/personagem\/filme\/603\/morpheus">Morpheus/)
    assert.match(dados.conteudo, /href="\/personagem\/filme\/603\/oraculo">Oráculo/) // o ator só do Must Watch
    assert.equal(dados.canonico, '/personagem/filme/603/neo')
    const pelaPonta = await dadosDaRota({ tipo: 'personagem', midia: 'filme', id: 603, slug: 'morph' }, { chaveTmdb: 'k', db })
    assert.equal(pelaPonta.canonico, '/personagem/filme/603/morpheus')
    assert.deepEqual(await dadosDaRota({ tipo: 'personagem', midia: 'filme', id: 603, slug: 'trinity' }, { chaveTmdb: 'k', db }), { naoExiste: true })
  } finally {
    globalThis.fetch = fetchOriginal
  }
})

test('endereços do site que usava o domínio antes (/en, /m) são de outro site; os do app não', () => {
  for (const c of ['/en/what_i_like_about_you', '/m/054fxq', '/en', '/m/']) assert.equal(ehDeOutroSite(c), true, c)
  for (const c of ['/titulo/filme/603', '/novidades', '/estudio/delart', '/ator/mw-joao', '/entrar']) assert.equal(ehDeOutroSite(c), false, c)
})

test('dublador com o índice em partes: a prévia junta as obras das partes (plano do índice em partes)', async () => {
  const principal = { nome: 'Mauro Ramos', partes: 2, obras: {} }
  const partes = [{ obras: {} }, { obras: { 'serie:1|9': { chave: 'serie:1', titulo: 'Bob Esponja', ano: '2025', personagem: 'Lula Molusco' } } }]
  const banco = { collection: (c) => ({ doc: () => ({
    get: async () => (c === 'dubladores' ? { exists: true, data: () => principal } : { exists: false }),
    collection: () => ({ get: async () => ({ docs: partes.map((p) => ({ data: () => p })) }) }),
  }) }) }
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ name: 'Mauro Ramos', biography: '', profile_path: '/foto.jpg' }) })
  try {
    const dados = await dadosDaRota({ tipo: 'pessoa', papel: 'ator', id: 1996790 }, { chaveTmdb: 'x', db: banco })
    assert.match(dados.descricao, /Lula Molusco \(Bob Esponja\)/)
  } finally {
    globalThis.fetch = fetchOriginal
  }
})
