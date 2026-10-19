/*
 * Fila de dublagem → "Pelos testadores": o que a função demandaDeDublagem contou
 * (functions/demandaDublagem.js), lido de indices/demandaDublagem. Testes em tests/demanda-dublagem.test.mjs.
 *   → [{ chave, tipo, id, titulo, poster, ano, pessoas, lista, viu, acompanha }]
 */
export function lerDemanda(doc) {
  if (!doc || doc.versao !== 1 || typeof doc.itens !== 'string') return []
  let itens
  try { itens = JSON.parse(doc.itens) } catch { return [] }
  return (Array.isArray(itens) ? itens : []).map(([chave, titulo, poster, ano, pessoas, lista, viu, acompanha]) => {
    const [tipo, id] = String(chave).split(':')
    return { chave, tipo, id: Number(id), titulo, poster, ano, pessoas, lista, viu, acompanha }
  })
}

/* "3 pessoas · 2 na lista · 1 viu" */
export function sinaisDaDemanda(d) {
  const partes = [`${d.pessoas} ${d.pessoas === 1 ? 'pessoa' : 'pessoas'}`]
  if (d.lista) partes.push(`${d.lista} na lista`)
  if (d.acompanha) partes.push(`${d.acompanha} ${d.acompanha === 1 ? 'acompanha' : 'acompanham'}`)
  if (d.viu) partes.push(`${d.viu} ${d.viu === 1 ? 'viu' : 'viram'}`)
  return partes.join(' · ')
}
