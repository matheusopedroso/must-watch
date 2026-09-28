/* Normaliza e formata listas de temporadas: [1,2,3,5] → "Temporadas 1–3, 5" */
export function limparTemporadas(valor) {
  if (!Array.isArray(valor)) return []
  return [...new Set(valor.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 200))].sort((a, b) => a - b)
}

export function rotuloTemporadas(valor) {
  const lista = limparTemporadas(valor)
  if (!lista.length) return ''
  const partes = []
  let inicio = lista[0]
  let anterior = lista[0]
  for (const n of [...lista.slice(1), null]) {
    if (n === anterior + 1) { anterior = n; continue }
    partes.push(inicio === anterior ? `${inicio}` : `${inicio}–${anterior}`)
    inicio = anterior = n
  }
  return `${lista.length === 1 ? 'Temporada' : 'Temporadas'} ${partes.join(', ')}`
}
