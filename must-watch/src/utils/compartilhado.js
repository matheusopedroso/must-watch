/*
 * "Compartilhar → Must Watch" (Web Share Target, ver vite.config.js → share_target): o que outro
 * app mandou vira um destino. Testes em tests/compartilhado.test.mjs.
 *
 *   { titulo, texto, link } → { codigo } | { busca } | null
 *     codigo: link/código do IMDb ou do TMDB (utils/codigoExterno.js) — abre o título direto
 *     busca:  nome para a Busca — do link do Letterboxd/JustWatch (o nome está no endereço) ou,
 *             sem isso, do próprio texto (sem os links, primeira linha, sem o "- IMDb" e afins)
 *
 * O Android costuma pôr o link no TEXTO (e não no campo de link): por isso os links são
 * procurados nos três campos.
 */
import { codigoExterno } from '@/utils/codigoExterno'

const LINKS = /https?:\/\/[^\s"'<>]+/gi

/* "the-matrix-1999" → "the matrix" (o ano no fim sai: a Busca acha melhor sem ele) */
const nomeDoEndereco = (slug) => decodeURIComponent(slug).replace(/-\d{4}$/, '').replace(/[-_]+/g, ' ').trim()

/* nome do filme a partir de um link conhecido (o nome está no caminho), ou null */
export function nomeNoLink(link) {
  const letterboxd = String(link).match(/letterboxd\.com\/(?:[^/]+\/)?film\/([^/?#]+)/i)
  if (letterboxd) return nomeDoEndereco(letterboxd[1])
  const justwatch = String(link).match(/justwatch\.com\/[a-z]{2}\/(?:filme|serie|movie|tv-show|tv-series)\/([^/?#]+)/i)
  if (justwatch) return nomeDoEndereco(justwatch[1])
  return null
}

/* o texto que sobra para buscar: sem links, a primeira linha, sem a assinatura do site */
export function textoParaBusca(texto) {
  const linha = String(texto || '').replace(LINKS, ' ').split(/\n/).map((l) => l.trim()).find(Boolean) || ''
  return linha
    .replace(/\s+[-–|·]\s+(IMDb|Letterboxd|JustWatch|TMDB|The Movie Database.*|Rotten Tomatoes|AdoroCinema)\s*$/i, '')
    .replace(/^["“'«]+|["”'»]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

export function lerCompartilhado({ titulo = '', texto = '', link = '' } = {}) {
  const links = [link, ...(String(texto).match(LINKS) || []), ...(String(titulo).match(LINKS) || [])].filter(Boolean)
  for (const l of links) {
    const codigo = codigoExterno(l)
    if (codigo) return { codigo }
  }
  // o código solto também vale ("tt0133093" mandado como texto)
  const solto = codigoExterno(String(texto).trim()) || codigoExterno(String(titulo).trim())
  if (solto) return { codigo: solto }
  for (const l of links) {
    const nome = nomeNoLink(l)
    if (nome) return { busca: nome }
  }
  const busca = textoParaBusca(titulo) || textoParaBusca(texto)
  return busca.length >= 2 ? { busca } : null
}
