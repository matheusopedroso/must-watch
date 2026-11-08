/*
 * Fotos da Dublagem Wiki que passam a ser nossas: ao salvar o complemento de uma pessoa, a foto da
 * wiki é baixada pela ponte /img/wiki, reduzida no navegador do admin para WebP (utils/reduzirImagem.js) e guardada no Storage
 * (services/firebase/imagens.js → copiarFotoDaWikiFirebase). Assim ela não some se a wiki apagar o
 * arquivo ou sair do ar. O crédito continua: origens.foto = 'wiki' (utils/origemFoto.js).
 * Passa pela ponte /img/wiki (functions/imagemProxy.js), que pede com o Referer da wiki: sem ele o CDN dela recusa (403).
 * Só regra. Testes em tests/foto-da-wiki.test.mjs.
 */
const HOST_WIKI = 'static.wikia.nocookie.net'
// começo do link das fotos da wiki: a migração (Admin → Sistema → Fotos da wiki) consulta por ele
export const PREFIXO_FOTO_WIKI = `https://${HOST_WIKI}/`
export const LARGURA_COPIA = 512 // um pouco acima dos 440px da foto guardada (utils/reduzirImagem.js)

export function ehFotoDaWiki(url) {
  try {
    return new URL(String(url || '')).hostname === HOST_WIKI
  } catch {
    return false
  }
}

/* a versão reduzida que a própria wiki gera (baixa bem menos): …/X.jpg/revision/latest/scale-to-width-down/512?cb=… */
export function urlWikiReduzida(url, largura = LARGURA_COPIA) {
  if (!ehFotoDaWiki(url)) return null
  const u = new URL(url)
  const m = /^(\/[^?#]+?\.(?:jpe?g|png|webp|gif))(?:\/revision\/latest(?:\/[a-z-]+\/\d+)?)?$/i.exec(u.pathname)
  if (!m) return null
  u.pathname = `${m[1]}/revision/latest/scale-to-width-down/${largura}`
  return u.toString()
}
