/*
 * Texto longo encurtado com "Ler mais" (sinopse na aba Detalhes do título, e o que mais precisar):
 * corta no fim de uma frase quando dá, senão na última palavra inteira, e põe as reticências.
 * Testes em tests/texto-longo.test.mjs.
 */
export const LIMITE_SINOPSE = 420

/* → { curto, cortado } (cortado = havia mais texto que o limite) */
export function encurtarTexto(texto, limite = LIMITE_SINOPSE) {
  const inteiro = String(texto || '').trim()
  if (inteiro.length <= limite) return { curto: inteiro, cortado: false }
  const trecho = inteiro.slice(0, limite)
  // fim de frase (". ", "! ", "? ") depois de 60% do limite: corta ali, sem reticências
  const fimDeFrase = Math.max(trecho.lastIndexOf('. '), trecho.lastIndexOf('! '), trecho.lastIndexOf('? '))
  if (fimDeFrase >= limite * 0.6) return { curto: trecho.slice(0, fimDeFrase + 1), cortado: true }
  const espaco = trecho.lastIndexOf(' ')
  const base = (espaco > limite * 0.6 ? trecho.slice(0, espaco) : trecho).replace(/[\s,;:.–—-]+$/, '')
  return { curto: `${base}…`, cortado: true }
}
