/*
 * O pedido ao Wikidata (utils/wikidata.js tem a regra): os códigos do AniList → os do TMDB. Sem chave, sem custo;
 * em lotes de LOTE_WIKIDATA. Falhou: segue sem (a linha fica "sem ator", como antes). → { [anilistId]: tmdbId }
 */
import { consultaTmdbDoAnilist, tmdbDaResposta, LOTE_WIKIDATA } from '@/utils/wikidata'

// a Wikimedia pede que o app se identifique (o navegador não deixa trocar o User-Agent: vai no Api-User-Agent)
const AGENTE = 'MustWatch/1.0 (https://mustwatch.com.br)'

export async function tmdbDoAnilist(ids = []) {
  const lista = [...new Set(ids.map(String))]
  const r = {}
  for (let i = 0; i < lista.length; i += LOTE_WIKIDATA) {
    const query = consultaTmdbDoAnilist(lista.slice(i, i + LOTE_WIKIDATA))
    if (!query) continue
    try {
      const resp = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { headers: { Accept: 'application/sparql-results+json', 'Api-User-Agent': AGENTE } })
      if (resp.ok) Object.assign(r, tmdbDaResposta(await resp.json()))
    } catch (e) {
      console.warn('[Must Watch] Wikidata indisponível:', e?.message || e)
    }
  }
  return r
}
