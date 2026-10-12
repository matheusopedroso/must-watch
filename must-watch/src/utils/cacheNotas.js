/*
 * O cache das notas externas (IMDb, Rotten Tomatoes, Metacritic, prêmios) no aparelho.
 *
 * Elas vêm da Cloud Function `notasOmdb`, que guarda a resposta por 7 dias no servidor. No
 * cliente o cache era só um Map de memória: recarregar a página, ou voltar ao app no dia
 * seguinte, chamava a função de novo para o MESMO título. Cada chamada é uma invocação paga.
 *
 * (A tela não espera mais por ela: `detalhes()` dispara o pedido e segue, e a linha de notas
 * aparece quando a resposta chega. Ver services/tmdb/detalhes.js.)
 *
 * Aqui o aparelho guarda pelos mesmos 7 dias do servidor. São poucos bytes por título, e com
 * teto: ao passar de MAX_NOTAS, as mais antigas saem. Nota é enfeite — localStorage cheio,
 * bloqueado ou com JSON estranho não pode derrubar a tela do título, então tudo volta "null"
 * e a vida segue sem cache.
 *
 * Testes em tests/cache-notas.test.mjs.
 */

export const NOTAS_CHAVE = 'mustwatch:notas-omdb:v1'
export const NOTAS_VALIDADE_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_NOTAS = 200

const deposito = () => (typeof localStorage !== 'undefined' ? localStorage : null)

function lerTudo(onde = deposito()) {
  try {
    const salvo = JSON.parse(onde?.getItem(NOTAS_CHAVE) || '{}')
    return salvo && typeof salvo === 'object' && !Array.isArray(salvo) ? salvo : {}
  } catch { return {} }
}

/* a nota guardada, se ainda estiver dentro da validade; senão `null` (quem chama pergunta) */
export function lerNota(imdbId, agora = Date.now(), onde = deposito()) {
  if (!imdbId) return null
  const entrada = lerTudo(onde)[imdbId]
  if (!entrada || typeof entrada !== 'object') return null
  const em = Number(entrada.em || 0)
  if (!em || agora - em >= NOTAS_VALIDADE_MS) return null
  return entrada.valor ?? null
}

/* guarda a nota e mantém só as MAX_NOTAS mais recentes */
export function guardarNota(imdbId, valor, agora = Date.now(), onde = deposito()) {
  if (!imdbId || !valor || !onde) return false
  try {
    const todas = { ...lerTudo(onde), [imdbId]: { em: agora, valor } }
    const recentes = Object.entries(todas)
      .sort((a, b) => Number(b[1]?.em || 0) - Number(a[1]?.em || 0))
      .slice(0, MAX_NOTAS)
    onde.setItem(NOTAS_CHAVE, JSON.stringify(Object.fromEntries(recentes)))
    return true
  } catch { return false } // sem espaço: fica só na memória desta sessão
}
