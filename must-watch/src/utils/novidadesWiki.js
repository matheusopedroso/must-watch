/*
 * "Novidades da wiki" no lote de importação (Admin → Importar dublagens): as regras puras. Quem
 * consulta a wiki é services/novidadesWiki.js. Testes em tests/novidades-wiki.test.mjs.
 *
 * Em vez de percorrer uma categoria em ordem alfabética, lê as páginas criadas ou editadas na
 * wiki desde a última vez (as mudanças recentes da wiki duram ~90 dias), fica só com as das
 * categorias de filmes e séries e importa as que ainda não estão no banco. Página editada que já
 * foi importada é pulada: a Auditoria → "Páginas que mudaram na wiki" cuida dela.
 */
import { CATEGORIAS, ehCategoriaDeJogo } from './importacaoLote.js'

const DIA = 24 * 60 * 60 * 1000
export const PRIMEIRA_VEZ_DIAS = 30 // na 1ª vez, olha o último mês
export const RETENCAO_DIAS = 89 // a wiki guarda ~90 dias de mudanças

/* desde quando ler: o guardado, sem passar do que a wiki ainda tem */
export function desdeDasNovidades(guardado, agora = Date.now()) {
  const minimo = agora - RETENCAO_DIAS * DIA
  const valor = Number(guardado) > 0 ? Number(guardado) : agora - PRIMEIRA_VEZ_DIAS * DIA
  return Math.max(valor, minimo)
}

/*
 * O tipo da página pelas categorias dela (os nomes sem "Categoria:"): a 1ª das categorias do lote
 * (utils/importacaoLote.js, na ordem de lá: "Filmes" antes de "Desenhos animados"); sem nenhuma,
 * pelo começo do nome ("Filmes da Disney" → filme, "Séries da Netflix" → série). null: não é
 * página de filme ou série (dublador, estúdio, personagem…).
 */
export function tipoPelasCategorias(categorias = []) {
  const nomes = new Set((categorias || []).map((c) => String(c).trim()))
  // jogo não existe no TMDB (e casaria errado com o filme de mesmo nome)
  if ([...nomes].some(ehCategoriaDeJogo)) return null
  const exata = CATEGORIAS.find((c) => !c.novidades && nomes.has(c.nome))
  if (exata) return exata.tipo
  for (const nome of nomes) {
    if (/^Filmes\b/i.test(nome)) return 'filme'
    if (/^(Séries|Novelas|Minisséries|Animes)\b/i.test(nome)) return 'serie'
  }
  // sem categoria de tipo, mas é uma produção dublada (dez/2026: ~9% das páginas): tenta série e filme
  if ([...nomes].some((n) => /^Dublagens dos anos \d/i.test(n))) return 'ambos'
  return null
}
