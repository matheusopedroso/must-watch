/*
 * O valor de "Outras vozes:" / "Vozes adicionais:" de uma ficha → os nomes. Sem dependências (o
 * leitor de fichas, services/dublagemWiki/textoSimples.js, importa por caminho relativo).
 *   "Bruna Matta, Denise Reis e Thiago Córdova." → ['Bruna Matta', 'Denise Reis', 'Thiago Córdova']
 */
export function nomesDasOutrasVozes(valor) {
  const nomes = String(valor || '')
    .replace(/\.?\s*(entre outros|e outros|etc)\.?\s*$/i, '')
    .split(/\s*[,;/]\s*|\s+e\s+/)
    .map((n) => n.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[.*]+$/g, '').replace(/\s+/g, ' ').trim())
    .filter((n) => n.length >= 3 && /\p{L}/u.test(n))
  return [...new Map(nomes.map((n) => [n.toLowerCase(), n])).values()]
}
