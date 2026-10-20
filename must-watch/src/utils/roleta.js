/*
 * Roleta da lista (tela da lista e do Quero ver, components/ModalRoleta.vue): sorteia um título para
 * ver hoje. Só as regras; a animação é a fita de pôsteres que passa e para no sorteado.
 * Testes em tests/roleta.test.mjs.
 */
export const TAMANHO_DA_FITA = 32

/*
 * Quem entra no sorteio: os da lista (na ordem dela), sem os já vistos (se pedido) e sem os que
 * já saíram nesta rodada (girar de novo não repete — até acabarem os que sobram).
 */
export function candidatosDaRoleta(itens = [], { jaVisto = () => false, soNaoVistos = true, jaSorteados = [] } = {}) {
  const base = (itens || []).filter((i) => i?.chave && (!soNaoVistos || !jaVisto(i.chave)))
  const fora = new Set(jaSorteados)
  const restantes = base.filter((i) => !fora.has(i.chave))
  // todos já saíram: recomeça com a lista inteira (melhor que travar)
  return restantes.length ? restantes : base
}

/* um índice de 0 a n-1 (aleatorio: Math.random, ou um fixo nos testes) */
export const sortear = (n, aleatorio = Math.random) => (n > 0 ? Math.min(n - 1, Math.floor(aleatorio() * n)) : -1)

/*
 * A fita que passa na tela: `tamanho` pôsteres tirados dos candidatos, terminando no sorteado; nunca
 * dois iguais lado a lado (com 2 ou mais candidatos), para a fita parecer girar mesmo em lista curta.
 */
export function fitaDaRoleta(candidatos = [], escolhido = null, { tamanho = TAMANHO_DA_FITA, aleatorio = Math.random } = {}) {
  if (!escolhido) return []
  if (candidatos.length < 2) return Array.from({ length: Math.min(tamanho, 6) }, () => escolhido)
  // montada de trás para a frente, a partir do sorteado: cada um diferente do vizinho da direita
  const fita = [escolhido]
  while (fita.length < tamanho) {
    const possiveis = candidatos.filter((c) => c.chave !== fita[0].chave)
    fita.unshift(possiveis[sortear(possiveis.length, aleatorio)])
  }
  return fita
}
