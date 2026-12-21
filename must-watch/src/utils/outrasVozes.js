/*
 * O valor de "Outras vozes:" / "Vozes adicionais:" de uma ficha → os nomes. Sem dependências (o
 * leitor de fichas, services/dublagemWiki/textoSimples.js, importa por caminho relativo).
 *   "Bruna Matta, Denise Reis e Thiago Córdova." → ['Bruna Matta', 'Denise Reis', 'Thiago Córdova']
 */
/*
 * Uma voz adicional com a nota dos episódios (21/12/2026): "Alexandre Apolinário (ep. 1-2, 7-9)" →
 * { nome: 'Alexandre Apolinário', nota: 'ep. 1-2, 7-9' }. O parêntese nunca fica no nome (virava outra pessoa).
 */
export function lerVozAdicional(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim()
  const notas = [...t.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim()).filter(Boolean)
  const nome = t.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[.*]+$/g, '').replace(/\s+/g, ' ').trim()
  return { nome, nota: notas.join('; ').slice(0, 80) || null }
}

// separa a lista por vírgula, ";", "/" e " e " — só FORA dos parênteses ("(ep. 1-2, 7-9)" é uma nota só)
function partesDaLista(valor) {
  const guardados = []
  const protegido = String(valor || '').replace(/\([^)]*\)/g, (m) => `\uE000${guardados.push(m) - 1}\uE000`)
  return protegido.split(/\s*[,;/]\s*|\s+e\s+/).map((p) => p.replace(/\uE000(\d+)\uE000/g, (_, i) => guardados[Number(i)]))
}

/* "Outras vozes: A (ep. 1), B e C" → [{ nome, nota }] (sem repetir a pessoa; a 1ª nota fica) */
export function vozesDasOutrasVozes(valor) {
  const limpo = String(valor || '').replace(/\.?\s*(entre outros|e outros|etc)\.?\s*$/i, '')
  const vozes = partesDaLista(limpo).map(lerVozAdicional).filter((v) => v.nome.length >= 3 && /\p{L}/u.test(v.nome))
  const porNome = new Map()
  for (const v of vozes) if (!porNome.has(v.nome.toLowerCase())) porNome.set(v.nome.toLowerCase(), v)
  return [...porNome.values()]
}

/* as notas pelo nome (em minúsculas), para quem monta as vozes a partir dos nomes (motorDeImportacao.js → vozesDaPrevia) */
export const notasDasVozes = (vozes = []) => Object.fromEntries(vozes.filter((v) => v.nota).map((v) => [v.nome.toLowerCase(), v.nota]))

export function nomesDasOutrasVozes(valor) {
  return vozesDasOutrasVozes(valor).map((v) => v.nome)
}
