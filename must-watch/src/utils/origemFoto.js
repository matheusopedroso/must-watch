/*
 * De onde vem a foto de uma pessoa, pelo próprio endereço (sem campo extra no banco):
 *   caminho do TMDB ("/abc.jpg")      → TMDB
 *   Fandom / Wikia                     → Dublagem Wiki
 *   upload.wikimedia.org               → Wikimedia Commons (a página do arquivo)
 *   Storage do app                     → foto enviada (sem legenda: a origem é sua), ou cópia de uma
 *                                        foto da wiki (origem 'wiki', utils/fotoDaWiki.js): credita a wiki
 *   outro link                         → domínio do site
 */
import { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'

export function origemFoto(foto, origem = null) {
  const valor = String(foto || '').trim()
  if (!valor) return null
  if (!/^https?:\/\//i.test(valor)) return { nome: 'TMDB', url: 'https://www.themoviedb.org' }
  let host = ''
  try { host = new URL(valor).hostname.replace(/^www\./, '') } catch { return null }
  if (/(wikia|fandom)\.(com|nocookie\.net)$/i.test(host)) return { nome: WIKI_NOME, url: WIKI_BASE }
  // Wikimedia Commons: a página do arquivo (o autor e a licença vêm do complemento, creditoFoto)
  if (host === 'upload.wikimedia.org') return { nome: 'Wikimedia Commons', url: paginaDoArquivoCommons(valor) }
  if (/firebasestorage\.(app|googleapis\.com)$/i.test(host) || host.endsWith('.appspot.com')) {
    return origem === 'wiki' ? { nome: WIKI_NOME, url: WIKI_BASE } : null
  }
  return { nome: host, url: `https://${host}` }
}

/* ".../commons/thumb/a/ab/Fulano.jpg/500px-Fulano.jpg" → a página do arquivo no Commons */
export function paginaDoArquivoCommons(url) {
  const m = String(url || '').match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/i)
  return m ? `https://commons.wikimedia.org/wiki/File:${m[1]}` : 'https://commons.wikimedia.org'
}
