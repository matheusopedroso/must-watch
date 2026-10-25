/*
 * Fotos da Dublagem Wiki que passam a ser nossas: ao salvar o complemento de uma pessoa, a foto da
 * wiki é baixada (pela ponte /img/wiki, que resolve o CORS), reduzida para WebP 256px e guardada no
 * Storage (services/firebase/imagens.js → copiarFotoDaWikiFirebase). Assim ela não some se a wiki
 * apagar o arquivo ou sair do ar. O crédito continua: origens.foto = 'wiki' (utils/origemFoto.js).
 * Só regra. Testes em tests/foto-da-wiki.test.mjs.
 */
import { SITE } from '@/utils/dominio'

const HOST_WIKI = 'static.wikia.nocookie.net'
export const LARGURA_COPIA = 512 // folga para o recorte quadrado de 256px (utils/reduzirImagem.js)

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

/* quem chama a ponte: no ar, o próprio endereço; rodando local (Vite), o site publicado */
export const origemDaPonte = (origem) => (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(String(origem || '')) ? SITE : origem)
