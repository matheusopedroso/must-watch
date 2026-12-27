/*
 * A gravação que NÃO muda nada (27/12/2026). Cada gravação em dubladores/ (e nas partes) dispara o gatilho do espelho
 * dos estúdios, e o Google cobra o gatilho (Cloud Run) e a entrega do documento inteiro (Pub/Sub) — em 26/12 foram
 * 12 mil disparos, a maioria de dublador que ficou igual (a versão do DubLanet regravava todos os da obra). O lote
 * compara o que vai gravar (set com merge) com o documento lido e pula o que já está assim.
 *   merge do Firestore: o mapa é SOMADO (o campo que não veio fica), a lista e o valor são TROCADOS, o "apagar" tira
 *   o campo. `ignorar`: campos de hora (atualizadoEm), que sempre mudam e não dizem nada.
 * Regra pura (functions/loteDublanet.js → gravarPlano, pelo dublagem.cjs).
 */
const ehMapa = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype

function igual(a, b) {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => igual(x, b[i]))
  }
  if (ehMapa(a) && ehMapa(b)) {
    const ka = Object.keys(a)
    return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && igual(a[k], b[k]))
  }
  return false
}

/* true se gravar `valor` (com merge) em cima de `atual` mudaria o documento */
export function mudaAlgo(atual, valor, { ehApagar = () => false, ignorar = ['atualizadoEm'] } = {}) {
  if (!ehMapa(atual)) return true
  const pular = new Set(ignorar)
  const muda = (velho, novo) => {
    for (const [k, v] of Object.entries(novo)) {
      if (pular.has(k)) continue
      const tem = Object.hasOwn(velho, k)
      if (ehApagar(v)) { if (tem) return true; continue }
      if (!tem) return true
      if (ehMapa(v) && ehMapa(velho[k])) { if (muda(velho[k], v)) return true; continue }
      if (!igual(velho[k], v)) return true
    }
    return false
  }
  return muda(atual, valor)
}
