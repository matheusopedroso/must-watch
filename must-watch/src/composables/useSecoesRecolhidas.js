/*
 * Quais seções do editor de especiais ficaram recolhidas (EditorEspecial.vue → "Recolher"), lembradas
 * neste aparelho por especial: ao abrir o mesmo especial de novo, elas continuam recolhidas. Só os
 * especiais já salvos (o novo ainda não tem endereço) e só os 20 mais recentes (utils/especiais.js →
 * lembrarRecolhidas). Sem armazenamento (aba anônima, bloqueado), funciona igual, só não lembra.
 *
 *   const recolhidas = useSecoesRecolhidas(() => props.original, () => secoes.value.map((s) => s.id))
 *   recolhidas.value   o Set dos ids recolhidos (troque o Set inteiro para gravar)
 */
import { ref, watch } from 'vue'
import { lembrarRecolhidas } from '@/utils/especiais'

const CHAVE = 'mustwatch:especiais-recolhidas'
function lerTudo() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {} } catch { return {} }
}

export function useSecoesRecolhidas(slug, idsDasSecoes) {
  const inicio = slug() ? lerTudo()[slug()] : null
  const recolhidas = ref(new Set(Array.isArray(inicio) ? inicio : []))
  watch([recolhidas, slug], ([conjunto, atual]) => {
    if (!atual) return
    const existentes = new Set(idsDasSecoes())
    const ids = [...conjunto].filter((id) => existentes.has(id))
    try { localStorage.setItem(CHAVE, JSON.stringify(lembrarRecolhidas(lerTudo(), atual, ids))) } catch { /* sem armazenamento */ }
  })
  return recolhidas
}
