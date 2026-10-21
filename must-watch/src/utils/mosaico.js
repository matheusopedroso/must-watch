/*
 * Fundo de pôsteres da tela de entrar (components/app/MosaicoPosteres.vue): divide os pôsteres
 * em colunas que rolam sem fim, uma subindo e a vizinha descendo, cada uma num ritmo.
 * Só regra, sem rede. Testes em tests/mosaico.test.mjs.
 */

/* posteres: caminhos do TMDB → [{ id, posteres, sobe, duracao }] (duração em segundos) */
export function colunasDoMosaico(posteres, { colunas = 10, porColuna = 8 } = {}) {
  const lista = [...new Set((Array.isArray(posteres) ? posteres : []).filter(Boolean))]
  if (!lista.length) return []
  return Array.from({ length: colunas }, (_, c) => ({
    id: c,
    // cada coluna começa adiante na lista: vizinhas não repetem o mesmo pôster lado a lado
    posteres: Array.from({ length: porColuna }, (_, i) => lista[(c * porColuna + i) % lista.length]),
    sobe: c % 2 === 0,
    duracao: 70 + (c % 3) * 15,
  }))
}
