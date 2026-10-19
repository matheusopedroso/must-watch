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

/*
 * Página da temporada → "Ir para o próximo": o primeiro episódio já exibido (sem data conta como
 * exibido) que a pessoa ainda não marcou. Só quando ela já viu algum desta temporada (quem não
 * começou tem o primeiro logo no topo). → número do episódio ou null.
 *   episodios: [{ numero, data: 'AAAA-MM-DD' | null }], visto(numero) → boolean, hoje: 'AAAA-MM-DD'
 */
export function proximoNaoVisto(episodios = [], visto = () => false, hoje = '') {
  const exibidos = episodios.filter((e) => !e.data || !hoje || e.data <= hoje)
  if (!exibidos.some((e) => visto(e.numero))) return null
  return exibidos.find((e) => !visto(e.numero))?.numero ?? null
}
