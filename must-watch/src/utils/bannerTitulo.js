/*
 * O banner que a pessoa escolhe para um título (plano Cinéfilo, recurso 'bannerTitulo' de
 * utils/planos.js): a cena do topo da página do filme ou da série — só para ela.
 *
 * Fica nas preferências da conta, `aparencia.bannersTitulos = { 'filme:123': '/caminho.jpg' }`,
 * o mesmo documento que já é gravado (como o banner do perfil): nenhuma gravação a mais, e vale
 * em todos os aparelhos. A trava fica na LEITURA (utils/planos.js): quem perde o plano volta a
 * ver a cena do TMDB, e a escolha continua guardada.
 *
 * Regra pura; quem usa é composables/useBannerTitulo.js. Testes em tests/banner-titulo.test.mjs.
 */

// o mapa vive no documento de preferências: um teto para ele não crescer sem fim (~50 bytes cada)
export const MAX_BANNERS_TITULOS = 300

const caminhoValido = (c) => typeof c === 'string' && /^\/[\w.-]+\.(jpe?g|png|webp)$/i.test(c)

/* a cena escolhida para o título, ou null */
export function bannerDoTitulo(aparencia, chave) {
  const c = aparencia?.bannersTitulos?.[chave]
  return chave && caminhoValido(c) ? c : null
}

/*
 * A aparência com a escolha gravada (caminho) ou desfeita (null). A última escolha vai para o fim
 * do mapa; passou do teto, saem as mais antigas. Não mexe no objeto recebido.
 */
export function comBannerDoTitulo(aparencia, chave, caminho, max = MAX_BANNERS_TITULOS) {
  const { bannersTitulos: antes, ...resto } = aparencia || {}
  const mapa = Object.fromEntries(Object.entries(antes && typeof antes === 'object' ? antes : {})
    .filter(([k, v]) => k !== chave && caminhoValido(v)))
  if (chave && caminhoValido(caminho)) mapa[chave] = caminho
  const entradas = Object.entries(mapa).slice(-max)
  return entradas.length ? { ...resto, bannersTitulos: Object.fromEntries(entradas) } : resto
}

// sem texto primeiro (é a que vira banner de verdade), depois português, inglês e o resto
const ORDEM_IDIOMA = (iso) => (!iso ? 0 : iso === 'pt' ? 1 : iso === 'en' ? 2 : 3)
const ROTULO_IDIOMA = { pt: 'Texto em português', en: 'Texto em inglês' }
const porVotos = (a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0)

/*
 * As cenas do TMDB (/images → backdrops) que servem de banner: no formato de tela (16:9, com
 * folga), com tamanho para o topo, sem repetir; sem texto primeiro e as mais votadas antes.
 * → [{ cena, rotulo }] (rótulo só na que tem texto escrito). A atual (o banner do TMDB) fica de fora: ela é o "Automático" do modal.
 */
export function opcoesDeBanner(backdrops = [], { atual = null, max = 40 } = {}) {
  const vistas = new Set()
  const boas = (backdrops || [])
    .filter((b) => caminhoValido(b?.file_path) && (b.width || 0) >= 780 && Math.abs((b.aspect_ratio || 0) - 1.778) < 0.1)
    .sort((a, b) => ORDEM_IDIOMA(a.iso_639_1) - ORDEM_IDIOMA(b.iso_639_1) || porVotos(a, b))
  const saida = []
  if (atual) vistas.add(atual)
  for (const b of boas) {
    if (vistas.has(b.file_path)) continue
    vistas.add(b.file_path)
    saida.push({ cena: b.file_path, rotulo: b.iso_639_1 ? (ROTULO_IDIOMA[b.iso_639_1] || 'Com texto') : '' })
  }
  return saida.slice(0, max)
}

/* as cenas da galeria do topo (celular) com a escolhida na frente, sem repetir */
export function cenasComBanner(cenas = [], banner = null) {
  return banner ? [banner, ...(cenas || []).filter((c) => c !== banner)] : cenas || []
}
