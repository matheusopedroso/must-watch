/*
 * Ficha de dublagem do DubLanet (www.dublanet.com.br/comunidade, fórum MyBB, seção Dublapédia).
 * Colar o link do tópico no "colar ficha" do modal de importação: o servidor busca a versão
 * simplificada do tópico (functions/dublanet.js → fichaDublanet; o site não deixa o navegador ler
 * direto) e esta regra tira o texto do 1º post — a ficha, no mesmo formato que o leitor de fichas
 * já entende (ESTÚDIO:, DIREÇÃO:, "Ator (Personagem): Dublador") — e as respostas (correções).
 * Uma página por vez, só quando o admin pede, e a obra leva o crédito com o link do tópico.
 * Só regra (app e servidor, via utils/paraServidor.js); testes em tests/ficha-dublanet.test.mjs.
 */
export const DUBLANET_NOME = 'DubLanet'
export const DUBLANET_BASE = 'https://www.dublanet.com.br/comunidade'
const BASE = DUBLANET_BASE
const MAX_TEXTO = 20_000
const MAX_RESPOSTAS = 10

/* o número do tópico em qualquer link do fórum: showthread.php?tid=N, thread-N.html, archive…?thread-N.html */
export function idDoTopicoDublanet(texto) {
  const m = String(texto || '').match(/dublanet\.com\.br\/\S*?(?:[?&]tid=(\d{1,9})|thread-(\d{1,9}))/i)
  return m ? Number(m[1] || m[2]) : null
}

/* o texto colado é SÓ o link (sem a ficha junto)? */
export const soLinkDublanet = (texto) => Boolean(idDoTopicoDublanet(texto)) && !/\s/.test(String(texto || '').trim())

export const urlDoTopicoDublanet = (tid) => `${BASE}/showthread.php?tid=${Number(tid)}`
export const urlArquivoDublanet = (tid) => `${BASE}/archive/index.php?thread-${Number(tid)}.html`

/*
 * A busca do fórum pelos títulos dos tópicos da Dublapédia (filmes, animações, animes, séries,
 * novelas): o "Buscar no DubLanet" do admin no título. O fórum aceita a busca pelo endereço.
 */
const FORUNS_DUBLAPEDIA = [32, 33, 34, 35, 36, 45]
export function urlBuscaDublanet(texto) {
  const q = new URLSearchParams({ action: 'do_search', keywords: String(texto || '').trim(), postthread: '2' })
  for (const f of FORUNS_DUBLAPEDIA) q.append('forums[]', String(f))
  return `${BASE}/search.php?${q.toString()}`
}

/* a fonte gravada na obra (crédito com link, como a da wiki) */
export const fonteDublanet = (tid, titulo = '') => ({ nome: DUBLANET_NOME, url: urlDoTopicoDublanet(tid), titulo: titulo || null })

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const desescapar = (t) => t
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)

/* o HTML de um post → texto: quebra de linha no <br>, sem tags, sem anexo, sem linhas vazias repetidas */
function textoDoPost(html) {
  return desescapar(String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/\[attachment=\d+\]/gi, '')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXTO)
}

/*
 * A versão simplificada (archive) de um tópico → { titulo, ficha, respostas: [{ autor, texto }] }
 * ou null quando não é um tópico (página de erro, tópico apagado).
 */
export function fichaDoArquivoDublanet(html) {
  const t = String(html || '')
  const titulo = desescapar((t.match(/<div id="fullversion">[\s\S]*?<a [^>]*>([^<]+)<\/a>/i) || [])[1] || '').trim()
  const posts = [...t.matchAll(/<div class="post">([\s\S]*?)<div class="message">([\s\S]*?)<\/div>\s*<\/div>/gi)]
    .map((m) => ({
      autor: desescapar((m[1].match(/<div class="author">[\s\S]*?<a [^>]*>([^<]+)<\/a>/i) || [])[1] || '').trim(),
      texto: textoDoPost(m[2]),
    }))
    .filter((p) => p.texto)
  if (!posts.length) return null
  const [primeiro, ...resto] = posts
  return { titulo: titulo.slice(0, 300), ficha: primeiro.texto, respostas: resto.slice(0, MAX_RESPOSTAS).map((p) => ({ autor: p.autor.slice(0, 80), texto: p.texto.slice(0, 2000) })) }
}
