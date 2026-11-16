/*
 * Qual endereço da ponte de imagens (functions/imagemProxy.js, em /img/**) usar para desenhar uma
 * foto no canvas sem "sujá-lo" (cartões, vídeos e a imagem de compartilhar). Só as três origens de
 * foto do app, que não mandam CORS:
 *   https://image.tmdb.org/t/p/w342/abc.jpg                         → /img/t/p/w342/abc.jpg
 *   https://static.wikia.nocookie.net/dublagem/images/a/ab/X.jpg/…   → /img/wiki/dublagem/images/a/ab/X.jpg/…
 *   https://firebasestorage.googleapis.com/v0/b/<bucket>/o/pessoas%2F1.webp?alt=media&token=…&v=9
 *                                                                    → /img/fs/pessoas/1.webp?v=9
 * Qualquer outro endereço → null (vai direto). Testes em tests/imagem-ponte.test.mjs.
 */
const PARAMETROS_WIKI = ['cb', 'path-prefix']

export function caminhoPelaPonte(url, origem) {
  try {
    const u = new URL(url, origem)
    if (u.hostname === 'image.tmdb.org') return `${origem}/img${u.pathname}`
    if (u.hostname === 'static.wikia.nocookie.net') {
      const params = new URLSearchParams()
      for (const k of PARAMETROS_WIKI) if (u.searchParams.get(k)) params.set(k, u.searchParams.get(k))
      const busca = params.toString()
      return `${origem}/img/wiki${u.pathname}${busca ? `?${busca}` : ''}`
    }
    if (u.hostname === 'firebasestorage.googleapis.com') {
      // /v0/b/<bucket>/o/<nome do objeto, codificado>
      const m = /^\/v0\/b\/[^/]+\/o\/([^/]+)$/.exec(u.pathname)
      if (!m) return null
      const objeto = decodeURIComponent(m[1])
      if (!/^((pessoas|personagens)\/[^/]+\.webp|previas\/ator\/[^/]+\.jpg)$/.test(objeto)) return null
      const v = u.searchParams.get('v')
      return `${origem}/img/fs/${objeto.split('/').map(encodeURIComponent).join('/')}${v ? `?v=${encodeURIComponent(v)}` : ''}`
    }
    return null
  } catch {
    return null
  }
}

/*
 * O caminho curto do TMDB ("/udDclJoHjfjb8Ekgsd4FDteOkCU.jpg", como os índices guardam pôster e
 * foto) → o endereço completo, para quem carrega a imagem direto (os desenhos em canvas). Sem isto,
 * o caminho era pedido ao próprio site e a imagem não carregava (a capa no mosaico de personagem).
 * Só o padrão do TMDB (20+ letras e números, sem hífen): o logo do app ("/must-watch-logo-600.png")
 * e os demais arquivos do site passam intactos. Tamanho padrão: w500 (o dos pôsteres de detalhe).
 */
const CAMINHO_TMDB = /^\/[A-Za-z0-9]{20,}\.(jpe?g|png|webp|svg)$/i
export const urlCompletaDoTmdb = (url, largura = 'w500') =>
  (typeof url === 'string' && CAMINHO_TMDB.test(url) ? `https://image.tmdb.org/t/p/${largura}${url}` : url)
