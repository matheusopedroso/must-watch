/*
 * As regras da ponte de imagens (/img): de onde cada imagem pode vir e o caminho seguro até ela.
 * Sem dependência nenhuma, de propósito: usada pela função imagemProxy.js (Firebase) e pelo
 * Cloudflare Worker (cloudflare/borda.js), que responde a mesma rota na borda.
 */
const TMDB_IMAGENS = 'https://image.tmdb.org'
// a wiki (Fandom) recusa o pedido com o User-Agent padrão do Node ("node"), como o Trakt:
// sem ele, toda foto da wiki voltava 502 (e a cópia para o Storage, utils/fotoDaWiki.js, falhava)
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch.com.br; contato@mustwatch.com.br)'
// e o CDN da wiki recusa (403) quem não vem da própria wiki (proteção contra hotlink): o pedido leva
// o Referer dela. Testado: sem ele, 403; com ele, 200 (scripts/copiarFotosWiki.cjs faz o mesmo).
const REFERER_WIKI = 'https://dublagem.fandom.com/'

/* /t/p/w1280/abc123.jpg — tamanho conhecido, nome sem barra, extensão de imagem */
const CAMINHO_VALIDO = /^\/t\/p\/(original|[wh]\d{2,4})\/[A-Za-z0-9._-]{8,64}\.(jpg|jpeg|png|webp|svg)$/i

/* devolve o caminho seguro, ou null (e aí a função responde 400 sem chamar ninguém) */
function caminhoDaImagem(bruto) {
  const semPrefixo = String(bruto || '').replace(/^\/img/, '')
  if (!CAMINHO_VALIDO.test(semPrefixo)) return null
  return semPrefixo
}

/* ─── a wiki ─── */
const WIKI_IMAGENS = 'https://static.wikia.nocookie.net'
// /dublagem/images/a/ab/Nome_da_Foto.jpg[/revision/latest[/scale-to-width-down/300]]
const CAMINHO_WIKI = /^\/[a-z0-9-]{2,40}\/images\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#\\]{1,200}\.(jpe?g|png|webp|gif)(\/revision\/latest(\/(scale-to-width-down|scale-to-width|thumbnail)\/\d{1,4})?)?$/i
const PARAMETROS_WIKI = { cb: /^\d{1,20}$/, 'path-prefix': /^[a-z-]{2,10}$/ }

/* ─── o Storage do projeto (só as pastas de imagem com leitura aberta) ─── */
// personagens/: o rosto do personagem copiado da wiki (o mosaico da voz, Divulgação → Mosaico)
const CAMINHO_STORAGE = /^(pessoas\/[A-Za-z0-9._%-]{1,120}\.webp|personagens\/[A-Za-z0-9._%-]{1,120}\.webp|previas\/ator\/[A-Za-z0-9._%-]{1,120}\.jpg)$/

/*
 * De onde vem a imagem pedida → { tipo: 'tmdb', caminho } | { tipo: 'wiki', url } | { tipo: 'fs', objeto } | null
 *   caminho: o req.path (com ou sem o /img); query: o req.query
 */
function origemDaImagem(bruto, query = {}) {
  const tmdb = caminhoDaImagem(bruto)
  if (tmdb) return { tipo: 'tmdb', caminho: tmdb }
  const semPrefixo = String(bruto || '').replace(/^\/img/, '')
  if (semPrefixo.includes('..')) return null
  if (semPrefixo.startsWith('/wiki/')) {
    const caminho = semPrefixo.slice('/wiki'.length)
    if (!CAMINHO_WIKI.test(caminho)) return null
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(query || {})) {
      if (!PARAMETROS_WIKI[k] || typeof v !== 'string' || !PARAMETROS_WIKI[k].test(v)) continue
      params.set(k, v)
    }
    const busca = params.toString()
    return { tipo: 'wiki', url: `${WIKI_IMAGENS}${caminho}${busca ? `?${busca}` : ''}` }
  }
  if (semPrefixo.startsWith('/fs/')) {
    const objeto = semPrefixo.slice('/fs/'.length)
    return CAMINHO_STORAGE.test(objeto) ? { tipo: 'fs', objeto } : null
  }
  return null
}

const TIPOS_DE_IMAGEM = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' }

module.exports = { TMDB_IMAGENS, WIKI_IMAGENS, USER_AGENT, REFERER_WIKI, CAMINHO_VALIDO, caminhoDaImagem, origemDaImagem, TIPOS_DE_IMAGEM }
