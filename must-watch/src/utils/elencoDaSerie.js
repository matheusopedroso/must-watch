/*
 * A ordem do elenco de uma SÉRIE (aggregate_credits do TMDB). Só pelo número de episódios, quem
 * protagonizou e saiu antes do fim afundava: em The Office, Steve Carell (Michael Scott, 140
 * episódios) caía para 14º, atrás de quem ficou as 9 temporadas — fora dos "Principais" e do trilho
 * "Dubladores desta obra". O TMDB marca o elenco creditado em `order` (0 = o primeiro nome).
 *
 * Regra: os primeiros creditados (order ≤ 5) vêm na frente, na ordem dos créditos — desde que
 * tenham feito ao menos 20% dos episódios de quem mais fez (o protagonista que só fez o piloto
 * não passa na frente); o resto segue pelo número de episódios, como antes, e no empate (as
 * centenas de participações de 1 episódio numa série longa) o mais famoso primeiro (popularity do
 * TMDB): Aubrey Plaza antes de um figurante.
 * Testes em tests/elenco-da-serie.test.mjs.
 */
export const ORDEM_DESTAQUE = 5
export const FRACAO_MINIMA = 0.2

const episodiosDe = (p) => Number(p?.total_episode_count || p?.episode_count
  || (p?.roles || []).reduce((t, r) => t + Number(r?.episode_count || 0), 0) || 0)

export function ordenarElencoDaSerie(cast = []) {
  const lista = Array.isArray(cast) ? cast.filter(Boolean) : []
  const maximo = Math.max(0, ...lista.map(episodiosDe))
  const ehDestaque = (p) => Number.isFinite(p?.order) && p.order <= ORDEM_DESTAQUE && episodiosDe(p) >= maximo * FRACAO_MINIMA
  const destaque = lista.filter(ehDestaque).sort((a, b) => a.order - b.order)
  const resto = lista.filter((p) => !ehDestaque(p))
    .sort((a, b) => episodiosDe(b) - episodiosDe(a) || Number(b?.popularity || 0) - Number(a?.popularity || 0))
  return [...destaque, ...resto]
}
