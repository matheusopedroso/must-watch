/*
 * Logo do título no topo da página (no lugar do nome em texto). As regras, testáveis:
 *   - escolherLogos: quais logos servem, na ordem de preferência
 *   - logoClaro: a logo aparece no fundo escuro do topo? (pela luminância dos pixels)
 * Quem carrega e mede a imagem é services/logoTitulo.js. Testes em tests/temas-logo.test.mjs.
 */
import { semAcentoMinusculo } from '@/utils/texto'

/* "Divertida Mente" ≠ "Inside Out"; "The Boys" = "The Boys" (sem acento, caixa e pontuação) */
const comparavel = (t) => semAcentoMinusculo(t).replace(/[^a-z0-9]+/g, '')

/*
 * logos: images.logos do TMDB. Em português primeiro (do Brasil antes; de Portugal nunca, porque o
 * nome lá costuma ser outro e soa como erro); a do idioma original só
 * quando o título no Brasil é o mesmo do original (senão a logo diria outro nome). Sem idioma
 * (símbolo, sem texto) por último. PNG antes de SVG (o SVG nem sempre tem tamanho para medir).
 * → até `max` caminhos, os mais votados primeiro dentro de cada grupo.
 */
/*
 * Logos que o TMDB marca como do Brasil mas dizem o nome de Portugal (ou outro nome errado): nunca
 * entram. A correção de verdade é no TMDB (trocar o país da logo para PT), que vale para todo mundo;
 * esta lista só cobre até lá. Clube da Luta (filme 550): as duas "Clube de Combate" marcadas BR.
 */
export const LOGOS_ERRADAS = new Set([
  '/lyFSC5i078jk12aNH4wUCNbCV8e.png',
  '/8oP6FP00ygllBLBfgQGxTOcvspH.png',
])

export function escolherLogos(logos = [], { titulo = '', tituloOriginal = '', idiomaOriginal = '', max = 3 } = {}) {
  const mesmoNome = Boolean(titulo) && comparavel(titulo) === comparavel(tituloOriginal || titulo)
  const grupo = (l) => {
    if (l.iso_639_1 === 'pt') return l.iso_3166_1 === 'BR' ? 0 : l.iso_3166_1 === 'PT' ? null : 1
    if (mesmoNome && l.iso_639_1 && l.iso_639_1 === idiomaOriginal) return 2
    if (mesmoNome && !l.iso_639_1) return 3
    return null
  }
  return (Array.isArray(logos) ? logos : [])
    .filter((l) => l?.file_path && !LOGOS_ERRADAS.has(l.file_path) && grupo(l) !== null && (l.aspect_ratio || 1) >= 0.8) // logo em pé quase sempre é símbolo, não o nome
    .map((l) => ({ caminho: l.file_path, grupo: grupo(l), svg: /\.svg$/i.test(l.file_path), voto: Number(l.vote_average || 0) }))
    .sort((a, b) => a.grupo - b.grupo || Number(a.svg) - Number(b.svg) || b.voto - a.voto)
    .slice(0, max)
    .map((l) => l.caminho)
}

/*
 * pixels: RGBA (getImageData). Luminância relativa média dos pixels visíveis (alfa > 40).
 * Contra o topo escuro (~#14100b), 0.12 dá contraste ~3:1 — o mínimo para texto grande.
 * Logo preta ou cinza-escura fica de fora (volta o nome em texto).
 */
export const LUMINANCIA_MINIMA = 0.12
const linear = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
export function luminanciaDosPixels(pixels) {
  let soma = 0
  let total = 0
  for (let i = 0; i + 3 < (pixels?.length || 0); i += 4) {
    if (pixels[i + 3] <= 40) continue
    soma += 0.2126 * linear(pixels[i]) + 0.7152 * linear(pixels[i + 1]) + 0.0722 * linear(pixels[i + 2])
    total++
  }
  return total ? soma / total : 0
}
export const logoClaro = (pixels) => luminanciaDosPixels(pixels) >= LUMINANCIA_MINIMA
