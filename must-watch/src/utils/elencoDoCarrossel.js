/*
 * A aba Elenco em cards (titulo/AbaElencoCards.vue): quem entra no carrossel e o rótulo das vozes do card.
 * Só regra; testes em tests/elenco-do-carrossel.test.mjs.
 */
import { plural } from '@/utils/numeros'

export const LIMITE_DO_CARROSSEL = 20

/* os principais na ordem; sobrando espaço, os demais que têm voz (o que se procura aqui); sem repetir */
export function elencoDoCarrossel(principais = [], secundarios = [], temVoz = () => false, limite = LIMITE_DO_CARROSSEL) {
  const vistos = new Set()
  const saida = []
  const chave = (p) => String(p?.id ?? `${p?.nome}|${p?.personagem}`)
  for (const p of [...principais, ...secundarios.filter(temVoz)]) {
    if (saida.length >= limite) break
    if (vistos.has(chave(p))) continue
    vistos.add(chave(p))
    saida.push(p)
  }
  return saida
}

/* "Voz: Wendel Bezerra" · "2 vozes" (versões) · '' sem dublador */
export function rotuloDasVozes(dubladores = []) {
  if (!dubladores.length) return ''
  return dubladores.length === 1 ? `Voz: ${dubladores[0].nome}` : plural(dubladores.length, 'voz', 'vozes')
}
