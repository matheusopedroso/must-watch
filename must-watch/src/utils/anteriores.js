/*
 * "Marcar anteriores": ao marcar um episódio, o que vem antes e ainda não foi marcado.
 * Funções puras (o composable useMarcarAnteriores pergunta e grava).
 */

// temporadas da série como { numero, episodios }, sem os especiais (temporada 0).
// Aceita os detalhes normalizados (temporadasDetalhes) ou a resposta crua do TMDB (seasons).
export const temporadasDe = (serie) => (serie?.temporadasDetalhes
  || (serie?.seasons || []).map((s) => ({ numero: s.season_number, episodios: s.episode_count })))
  .filter((t) => Number(t.numero) > 0)

// números 1…ate que ainda não foram vistos
export const faltando = (ate, visto) => Array.from({ length: Math.max(0, Number(ate) || 0) }, (_, i) => i + 1)
  .filter((n) => !visto(n))

/*
 * O que oferecer ao marcar o episódio `numero` da `temporada`:
 *   { episodios: [n…] desta temporada, temporadas: [t…] anteriores incompletas }
 * visto(temporada, episodio) → boolean
 */
export function planejarAnteriores({ temporada, numero, temporadas = [], visto }) {
  const t = Number(temporada)
  const episodios = faltando(Number(numero) - 1, (n) => visto(t, n))
  const incompletas = temporadas
    .filter((x) => Number(x.numero) > 0 && Number(x.numero) < t && x.episodios > 0) // sem especiais (0)
    .filter((x) => faltando(x.episodios, (n) => visto(Number(x.numero), n)).length > 0)
    .map((x) => Number(x.numero))
    .sort((a, b) => a - b)
  return { episodios, temporadas: incompletas }
}

const listaComE = (itens) => (itens.length === 1 ? String(itens[0]) : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`)

// textos da pergunta (null quando não há nada a oferecer)
export function textosAnteriores({ numero, episodios = [], temporadas = [] }) {
  if (!episodios.length && !temporadas.length) return null
  const partes = []
  if (episodios.length) {
    partes.push(episodios.length === 1
      ? `o episódio ${episodios[0]} desta temporada`
      : `os episódios ${episodios[0]} ao ${episodios[episodios.length - 1]} desta temporada`)
  }
  if (temporadas.length) partes.push(temporadas.length === 1 ? `a temporada ${temporadas[0]}` : `as temporadas ${listaComE(temporadas)}`)
  const plural = temporadas.length > 0 || episodios.length > 1
  return {
    titulo: temporadas.length ? 'Marcar o que vem antes também?' : 'Marcar os anteriores também?',
    mensagem: `Você marcou o episódio ${numero}. Marcar também ${partes.join(' e ')} como vist${plural ? 'os' : 'o'}?`,
  }
}

// data de hoje no formato do TMDB (AAAA-MM-DD), pelo dia LOCAL
export const hojeIso = (data = new Date()) => [
  data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0'),
].join('-')

// episódios de uma temporada anterior a marcar: já lançados e ainda não vistos
export const lancadosNaoVistos = (episodios = [], visto, hoje = hojeIso()) => episodios
  .filter((e) => !e.data || e.data <= hoje)
  .map((e) => e.numero)
  .filter((n) => !visto(n))
