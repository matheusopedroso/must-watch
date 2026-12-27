/*
 * Os maiores LANÇAMENTOS nos cinemas no topo do banner da Início (27/12/2026): os em cartaz no Brasil (TMDB
 * now_playing com region=BR: services/tmdb/lancamentos.js, 1 consulta por dia no aparelho), lançados há até
 * DIAS_DE_LANCAMENTO dias, com pôster e fundo (o banner usa o fundo), pela popularidade. O resto do banner segue
 * sendo o sorteio das sugestões (stores/sessao.js → sortear). Regra pura.
 */
export const LANCAMENTOS_NO_BANNER = 3
export const DIAS_DE_LANCAMENTO = 45
const DIA = 86_400_000

/* → até `quantos` filmes, marcados emCartaz (o selo "Nos cinemas" do banner) */
export function maioresLancamentos(lista, { hoje = Date.now(), evitar = new Set(), quantos = LANCAMENTOS_NO_BANNER } = {}) {
  const desde = hoje - DIAS_DE_LANCAMENTO * DIA
  return (Array.isArray(lista) ? lista : [])
    .filter((m) => {
      const quando = Date.parse(`${m?.lancamento}T12:00:00-03:00`)
      return m?.chave && m.poster && m.fundo && !m.adulto && !evitar.has(m.chave) && quando >= desde && quando <= hoje
    })
    .sort((a, b) => (b.popularidade || 0) - (a.popularidade || 0))
    .slice(0, quantos)
    .map((m) => ({ ...m, emCartaz: true }))
}

/* os lançamentos primeiro e depois as sugestões, sem repetir o mesmo título, até `total` */
export function comLancamentosNoTopo(sugestoes, lancamentos, total) {
  const vistos = new Set((lancamentos || []).map((m) => m.chave))
  return [...(lancamentos || []), ...(sugestoes || []).filter((m) => !vistos.has(m.chave))].slice(0, total)
}
