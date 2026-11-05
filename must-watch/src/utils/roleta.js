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
/*
 * "Quanto tempo você tem?": o limite em minutos (o filme inteiro; da série, um episódio). Quem não
 * tem a duração guardada fica de fora com limite (não dá para saber se cabe).
 */
export const TEMPOS_DA_ROLETA = [
  { minutos: null, rotulo: 'Tanto faz' },
  { minutos: 60, rotulo: '1h' },
  { minutos: 90, rotulo: '1h30' },
  { minutos: 120, rotulo: '2h' },
]
export const cabeNoTempo = (item, maxMinutos) => !maxMinutos || (Number(item?.duracao) > 0 && Number(item.duracao) <= maxMinutos)

export function candidatosDaRoleta(itens = [], { jaVisto = () => false, soNaoVistos = true, jaSorteados = [], maxMinutos = null } = {}) {
  const base = (itens || []).filter((i) => i?.chave && (!soNaoVistos || !jaVisto(i.chave)) && cabeNoTempo(i, maxMinutos))
  const fora = new Set(jaSorteados)
  const restantes = base.filter((i) => !fora.has(i.chave))
  // todos já saíram: recomeça com a lista inteira (melhor que travar), menos o último que saiu
  // (girar de novo e cair no mesmo parece que não girou)
  if (restantes.length) return restantes
  const ultimo = jaSorteados[jaSorteados.length - 1]
  return base.length > 1 ? base.filter((i) => i.chave !== ultimo) : base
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
