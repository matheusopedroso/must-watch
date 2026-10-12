/*
 * Para onde um trilho de slides vai quando a pessoa solta o arrasto do mouse (carrossel e
 * banner das Sugestões — composables/useArrastarSlides.js). Fora do composable para poder
 * testar sem DOM: tests/arrasto.test.mjs.
 *
 *   dx      quanto o mouse andou desde que apertou (negativo = puxou para a esquerda)
 *   inicio  o slide que estava no centro quando apertou
 *   perto   o slide mais perto do centro agora, quando soltou
 *
 * Um puxão curto (≥ LIMIAR_TROCA) já passa para o vizinho; um puxão longo vai para o que
 * estiver mais perto. Abaixo do limiar, volta para onde estava.
 */
export const LIMIAR_ARRASTO = 6 // px até contar como arrasto (abaixo disso é clique)
export const LIMIAR_TROCA = 40 // px para passar ao slide vizinho

export function alvoDoArrasto({ dx, inicio, perto }) {
  if (dx <= -LIMIAR_TROCA) return Math.max(perto, inicio + 1)
  if (dx >= LIMIAR_TROCA) return Math.min(perto, inicio - 1)
  return inicio
}
