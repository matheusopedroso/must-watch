/*
 * Lotes de gravação do Firestore (writeBatch) que cabem no limite: até 500 operações e ~10 MB por
 * pedido (o servidor recusa acima de 18 MB: "Request payload size exceeds the limit", 25/11/2026,
 * ao juntar estúdios com centenas de índices de dublador). Ficamos em 400 e 8 MB, com folga.
 *   tamanhoAproximado(valor)       → bytes aproximados (o JSON; exagera um pouco, a favor da folga)
 *   planoDeLotes(itens, limites)   → [[item…], …] — cada item com `tamanho`; a ordem é mantida
 * Um item sozinho maior que o limite vai num lote só dele (o Firestore decide; 1 documento ≤ 1 MB).
 * Testes em tests/lotes-gravacao.test.mjs.
 */
export const MAX_OPERACOES = 400
export const MAX_BYTES = 8 * 1024 * 1024

export function tamanhoAproximado(valor) {
  try {
    return new TextEncoder().encode(JSON.stringify(valor ?? null)).length
  } catch {
    return MAX_BYTES // não deu para medir: vai sozinho
  }
}

export function planoDeLotes(itens = [], { maxOperacoes = MAX_OPERACOES, maxBytes = MAX_BYTES } = {}) {
  const lotes = []
  let atual = []
  let bytes = 0
  for (const item of itens) {
    const tamanho = Number(item?.tamanho) || 0
    if (atual.length && (atual.length >= maxOperacoes || bytes + tamanho > maxBytes)) {
      lotes.push(atual)
      atual = []
      bytes = 0
    }
    atual.push(item)
    bytes += tamanho
  }
  if (atual.length) lotes.push(atual)
  return lotes
}
