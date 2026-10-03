/*
 * De onde vem a foto de uma pessoa, pelo próprio endereço (sem campo extra no banco):
 *   caminho do TMDB ("/abc.jpg")      → TMDB
 *   Fandom / Wikia                     → Dublagem Wiki
 *   Storage do app                     → foto enviada (sem legenda: a origem é sua)
 *   outro link                         → domínio do site
 */
import { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'

export function origemFoto(foto) {
  const valor = String(foto || '').trim()
  if (!valor) return null
  if (!/^https?:\/\//i.test(valor)) return { nome: 'TMDB', url: 'https://www.themoviedb.org' }
  let host = ''
  try { host = new URL(valor).hostname.replace(/^www\./, '') } catch { return null }
  if (/(wikia|fandom)\.(com|nocookie\.net)$/i.test(host)) return { nome: WIKI_NOME, url: WIKI_BASE }
  if (/firebasestorage\.(app|googleapis\.com)$/i.test(host) || host.endsWith('.appspot.com')) return null
  return { nome: host, url: `https://${host}` }
}
