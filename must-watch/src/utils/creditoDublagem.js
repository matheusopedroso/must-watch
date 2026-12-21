/*
 * Quem creditar nos dados de dublagem (components/CreditoDublagem.vue e a aba Elenco).
 *   Obra com fonte: a fonte da obra primeiro (com o link da página/tópico), depois as fontes que
 *     completaram as vozes (origem de cada dublador), com o link do site.
 *   Obra sem fonte: as fontes das vozes; páginas gerais (dublador, estúdio): todas as fontes.
 * Só a Dublagem Wiki leva licença (CC BY-SA); DubLanet e AniList levam o link.
 * Sem imports com "@": a API da borda (utils/dublagemParaApi.js) usa o mesmo crédito.
 * Testes: tests/credito-dublagem.test.mjs
 */
import { WIKI_BASE, WIKI_LICENCA, WIKI_NOME, ehDaWiki } from './fontes.js'
import { DUBLANET_BASE, DUBLANET_NOME } from './fichaDublanet.js'
import { ANILIST_BASE, ANILIST_NOME } from './fichaAnilist.js'

const FONTES = {
  wiki: { id: 'wiki', artigo: 'da', nome: WIKI_NOME, url: WIKI_BASE, licenca: WIKI_LICENCA },
  dublanet: { id: 'dublanet', artigo: 'do', nome: DUBLANET_NOME, url: DUBLANET_BASE, licenca: null },
  anilist: { id: 'anilist', artigo: 'do', nome: ANILIST_NOME, url: ANILIST_BASE, licenca: null },
}
const ORDEM = ['wiki', 'dublanet', 'anilist']

// a fonte da obra vem do nome gravado (dublagens/{obra}.fonte.nome); sem nome, não é crédito de uma obra
function idDaFonte(nome) {
  if (!nome) return null
  if (nome === DUBLANET_NOME) return 'dublanet'
  if (nome === ANILIST_NOME) return 'anilist'
  return 'wiki'
}

export function fontesDoCredito({ url = '', nome = '', origens = [] } = {}) {
  const daObra = idDaFonte(nome)
  const dasVozes = ORDEM.filter((id) => origens.includes(id))
  const ids = daObra
    ? [daObra, ...dasVozes.filter((id) => id !== daObra)]
    : (dasVozes.length ? dasVozes : ORDEM)
  // o link exato: a página/tópico da obra, ou a página da wiki de um estúdio/dublador
  const proprio = (id) => url && (id === daObra || (!daObra && id === 'wiki' && ehDaWiki({ url })))
  return ids.map((id) => (proprio(id) ? { ...FONTES[id], url } : FONTES[id]))
}
