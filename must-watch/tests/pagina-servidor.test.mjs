import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  htmlDaObra, htmlDaPessoa, htmlDoEstudio, htmlDaTemporada, htmlDoEpisodio, vozesDaDublagem, caminhoDaPessoa, caminhoDaObra, escaparHtml,
} from '@/utils/paginaServidor'

const elenco = [
  { id: 1, nome: 'Omar Sy', personagem: 'Assane Diop (voice)' },
  { id: 2, nome: 'Ludivine Sagnier', personagem: 'Claire' },
  { id: 3, nome: 'Sem Dublagem', personagem: '' },
]
const atores = {
  1: { lista: [{ id: 7339, nome: 'Wendel Bezerra' }] },
  2: { id: null, nome: 'Fulana de Tal' }, // formato antigo, sem id: página local pelo nome
}

test('obra: nome, sinopse, dublagem com links, ficha com estúdio, elenco e direção', () => {
  const html = htmlDaObra({
    tipo: 'serie', id: 96677, nome: 'Lupin', ano: '2021', sinopse: 'Assane quer vingança.', generos: ['Drama', 'Crime'],
    elenco, direcao: [{ id: 9, nome: 'George Kay' }], atores,
    ficha: { versoes: [{ estudio: 'Delart - 1ª Temporada', direcao: 'Marisa Leal', traducao: 'Paloma Nascimento', ano: '2021' }] },
  })
  assert.match(html, /^<div class="ssr">/)
  assert.match(html, /<h1>Lupin \(2021\)<\/h1>/)
  assert.match(html, /Série · 2021 · Drama, Crime/)
  assert.match(html, /<a href="\/ator\/1">Omar Sy<\/a> \(<a href="\/personagem\/serie\/96677\/assane-diop">Assane Diop<\/a>\) — voz de <a href="\/ator\/7339">Wendel Bezerra<\/a>/)
  assert.match(html, /voz de <a href="\/ator\/mw-fulana-de-tal">Fulana de Tal<\/a>/)
  assert.match(html, /Estúdio: <a href="\/estudio\/delart">Delart<\/a>/)
  assert.match(html, /Direção de dublagem: Marisa Leal/)
  assert.match(html, /<h2>Criação<\/h2><ul><li><a href="\/diretor\/9">George Kay<\/a>/)
  // quem não tem dublagem fica só no elenco
  assert.equal(html.match(/Sem Dublagem/g).length, 1)
  assert.match(html, /<a href="\/dubladores">Dubladores<\/a>/)
})

test('obra sem dublagem: sem a seção, o resto continua', () => {
  const html = htmlDaObra({ tipo: 'filme', nome: 'X', elenco: [{ id: 5, nome: 'A', personagem: 'B' }] })
  assert.doesNotMatch(html, /Dublagem brasileira/)
  assert.match(html, /<a href="\/ator\/5">A<\/a> como B/)
  assert.doesNotMatch(html, /<h2>Direção<\/h2>/, 'sem direção, sem a seção')
})

test('texto do TMDB não vira HTML', () => {
  const html = htmlDaObra({ tipo: 'filme', nome: '<script>alert(1)</script>', sinopse: 'a & "b"' })
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(html.includes('a &amp; &quot;b&quot;'))
  assert.equal(escaparHtml(null), '')
})

test('pessoa: personagens dublados com link para a obra, sem repetir', () => {
  const obras = {
    a: { chave: 'serie:1', titulo: 'One Piece', ano: '2023', personagem: 'Zoro', atorNome: 'Kazuya Nakai' },
    b: { chave: 'serie:1', titulo: 'One Piece', ano: '2023', personagem: 'Zoro' },
    c: { chave: 'filme:2', titulo: 'Filme', ano: '2010', personagem: '', atorNome: 'Fulano' },
    d: { chave: 'jogo:3', titulo: 'Inválido' },
  }
  const html = htmlDaPessoa({ nome: 'Glauco', descricao: 'Voz brasileira de Zoro.', obras })
  assert.match(html, /<a href="\/titulo\/serie\/1">One Piece<\/a> \(2023\) — <a href="\/personagem\/serie\/1\/zoro">Zoro<\/a> \(Kazuya Nakai\)/)
  assert.match(html, /<a href="\/titulo\/filme\/2">Filme<\/a> \(2010\) — dublando Fulano/)
  assert.equal(html.match(/One Piece/g).length, 1)
  assert.doesNotMatch(html, /Inválido/)
  assert.match(html, /<nav class="ssr-trilha"><a href="\/">Must Watch<\/a> › <a href="\/dubladores">Dubladores<\/a><\/nav>/)
})

test('estúdio: títulos e dubladores das partes', () => {
  const html = htmlDoEstudio({ nome: 'Delart', partes: [
    { obras: { 'filme:1': { titulo: 'A', ano: '2020' } }, dubladores: { 7339: { nome: 'Wendel' } } },
    { obras: { 'serie:2': { titulo: 'B', ano: '2021' } }, dubladores: { 'mw-fulano': { nome: 'Fulano' } } },
  ] })
  assert.match(html, /<a href="\/titulo\/serie\/2">B<\/a> \(2021\)<\/li><li><a href="\/titulo\/filme\/1">A<\/a>/)
  assert.match(html, /<a href="\/ator\/mw-fulano">Fulano<\/a>/)
  assert.match(html, /<a href="\/ator\/7339">Wendel<\/a>/)
})

test('estúdio: os personagens marcantes com link para a página de cada um', () => {
  const html = htmlDoEstudio({ nome: 'Unidub', partes: [
    { obras: { 'serie:12971': { titulo: 'Dragon Ball Z', ano: '1989' } }, marcantes: [{ n: 'Goku', k: 'Son Goku', o: 'serie:12971', q: 5 }, { n: 'Sem obra', k: 'X', o: 'jogo:1' }] },
  ] })
  assert.match(html, /<h2>Personagens marcantes<\/h2><ul><li><a href="\/personagem\/serie\/12971\/son-goku">Goku<\/a> em Dragon Ball Z<\/li><\/ul>/)
  assert.doesNotMatch(html, /Sem obra/)
  assert.doesNotMatch(htmlDoEstudio({ nome: 'X', partes: [{ obras: {} }] }), /Personagens marcantes/)
})

test('temporada e episódio apontam para a série', () => {
  assert.match(htmlDaTemporada({ serieId: 1, serie: 'Dark', temporada: 2, episodios: [{ numero: 1, nome: 'Início' }] }),
    /<a href="\/episodio\/1\/2\/1">1\. Início<\/a>/)
  assert.match(htmlDoEpisodio({ serieId: 1, serie: 'Dark', temporada: 2, episodio: 3, nome: 'X' }),
    /<a href="\/serie\/1\/temporada\/2">2ª temporada<\/a>/)
})

test('caminhos e vozes para a description', () => {
  assert.equal(caminhoDaPessoa({ id: 5 }), '/ator/5')
  assert.equal(caminhoDaPessoa({ local: 'mw-x' }), '/ator/mw-x')
  assert.equal(caminhoDaPessoa({ nome: 'Ana Lúcia' }), '/ator/mw-ana-lucia')
  assert.equal(caminhoDaObra('serie:9'), '/titulo/serie/9')
  assert.equal(caminhoDaObra('x:9'), null)
  assert.deepEqual(vozesDaDublagem(elenco, atores), [
    { dublador: 'Wendel Bezerra', personagem: 'Assane Diop (voice)' },
    { dublador: 'Fulana de Tal', personagem: 'Claire' },
  ])
})

test('preload do topo: os mesmos tamanhos que a página pede (celular a galeria, telas largas a cena); caminho estranho não entra', async () => {
  const { preloadDoTopo } = await import('@/utils/paginaServidor')
  const { SIZES_CENA, srcsetBanner, srcsetFundo } = await import('@/services/tmdb/imagens')
  const html = preloadDoTopo('/abc.jpg')
  assert.ok(html.includes(`media="(max-width: 560px)" imagesrcset="${srcsetFundo('/abc.jpg')}" imagesizes="100vw"`), 'celular: a galeria')
  assert.ok(html.includes(`media="(min-width: 561px)" imagesrcset="${srcsetBanner('/abc.jpg')}" imagesizes="${SIZES_CENA}"`), 'telas largas: a cena do topo')
  // e as páginas pedem igual (senão o navegador baixa duas)
  const { readFileSync } = await import('node:fs')
  const ler = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
  for (const f of ['views/DetalhesView.vue', 'components/colecao/PaginaColecao.vue']) assert.match(ler(f), /:srcset="srcsetBanner\([^)]+\)"\s+:sizes="SIZES_CENA"/, f)
  assert.match(ler('components/titulo/HeroGaleria.vue'), /srcsetFundo\(c\)\)[^\n]*\n\s+sizes="100vw"/)
  assert.equal(preloadDoTopo(null), '')
  assert.equal(preloadDoTopo('/a"><script>.jpg'), '')
})

test('obra com imagem: o topo igual ao do app (cena 16:9, srcset 780/1280) com o título; sem h1 repetido', () => {
  const html = htmlDaObra({ tipo: 'serie', nome: 'Lupin', ano: '2021', generos: ['Crime'], fundo: '/cena.jpg' })
  assert.match(html, /^<header class="ssr-topo-titulo"><picture><source media="\(min-width: 561px\)" srcset="[^"]+original\/cena\.jpg 1920w" sizes="max\(100vw, 107vh\)"><img class="ssr-cena" src="https:\/\/image\.tmdb\.org\/t\/p\/w780\/cena\.jpg" srcset="[^"]+w780\/cena\.jpg 780w, [^"]+w1280\/cena\.jpg 1280w" sizes="100vw"/)
  assert.match(html, /<span class="ssr-chip">Série<\/span><h1>Lupin<\/h1><p class="ssr-meta">2021 · Crime<\/p>/)
  assert.equal(html.match(/<h1>/g).length, 1)
  // caminho estranho: sem topo, com o h1 de sempre
  assert.match(htmlDaObra({ tipo: 'filme', nome: 'X', fundo: '/a"b.jpg' }), /^<div class="ssr"><nav/)
})

test('título de uma franquia: o link para a página dela (o caminho do Google até a franquia)', () => {
  const html = htmlDaObra({ tipo: 'filme', nome: 'Harry Potter e a Pedra Filosofal', ano: '2001', franquia: { id: 1241, nome: 'Harry Potter: Coleção' } })
  assert.match(html, /Faz parte da franquia <a href="\/franquia\/1241">Harry Potter<\/a>/)
  assert.doesNotMatch(htmlDaObra({ tipo: 'filme', nome: 'Matrix' }), /franquia/)
})

test('preloadDaFoto: a foto do topo da pessoa, nos tamanhos da página (srcset e sizes de PessoaView)', async () => {
  const { preloadDaFoto } = await import('@/utils/paginaServidor')
  const { srcsetFoto } = await import('@/services/tmdb/imagens')
  const tmdb = preloadDaFoto('/abc.jpg')
  assert.match(tmdb, /rel="preload" as="image" fetchpriority="high" referrerpolicy="no-referrer"/)
  assert.ok(tmdb.includes(`imagesrcset="${srcsetFoto('/abc.jpg')}"`), 'o mesmo srcset da página (senão baixa duas)')
  assert.match(tmdb, /imagesizes="\(max-width: 560px\) 100vw, 260px"/)
  // e a página pede igual: mudou o sizes de um lado, mude do outro
  const { readFileSync } = await import('node:fs')
  assert.match(readFileSync(new URL('../src/views/PessoaView.vue', import.meta.url), 'utf8'), /sizes="\(max-width: 560px\) 100vw, 260px"/)
  assert.match(preloadDaFoto('https://firebasestorage.googleapis.com/v0/b/x/o/foto.jpg?alt=media'), /href="https:\/\/firebasestorage/)
  assert.equal(preloadDaFoto(null), '')
  assert.equal(preloadDaFoto('/a"><script>.jpg'), '')
  assert.equal(preloadDaFoto('javascript:alert(1)'), '')
})

test('fotoExibidaDaPessoa: a própria marcada como "Meu", senão a do TMDB, senão a própria', async () => {
  const { fotoExibidaDaPessoa } = await import('@/utils/fotoPessoa')
  assert.equal(fotoExibidaDaPessoa({ foto: 'https://x/f.jpg', sobrepor: ['foto'] }, '/tmdb.jpg'), 'https://x/f.jpg')
  assert.equal(fotoExibidaDaPessoa({ foto: 'https://x/f.jpg' }, '/tmdb.jpg'), '/tmdb.jpg')
  assert.equal(fotoExibidaDaPessoa({ foto: 'https://x/f.jpg' }, null), 'https://x/f.jpg')
  assert.equal(fotoExibidaDaPessoa(null, null), null)
})
