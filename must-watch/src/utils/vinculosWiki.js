/*
 * Admin → Auditoria → "Conferir vínculos com a wiki": a dublagem de cada obra veio da página
 * certa? Compara o ano da obra (TMDB, pelos índices) com o da página da wiki. Ano a mais de 1 de
 * distância = provavelmente o remake ou a versão antiga de mesmo nome (o caso "Aladdin").
 * O índice vem da rotina semanal (functions/vinculosWiki.js); o ano das páginas que não o têm
 * no nome o navegador lê da wiki, 50 por vez, e guarda (o ano de uma página quase nunca muda).
 * Testes em tests/vinculos-wiki.test.mjs.
 */
export const CHAVE_ANOS_PAGINAS = 'mustwatch:vinculos-wiki-anos'

/* indices/vinculosWiki → [{ chave, tipo, id, pagina, anoObra, anoPagina, revid, importadoEm }] */
export function lerVinculos(doc) {
  if (!doc || doc.versao !== 1 || typeof doc.itens !== 'string') return []
  let itens
  try { itens = JSON.parse(doc.itens) } catch { return [] }
  return (Array.isArray(itens) ? itens : []).map(([chave, pagina, anoObra, anoPagina, revid, importadoEm]) => {
    const [tipo, id] = String(chave).split(':')
    return {
      chave: String(chave), tipo, id: Number(id) || id, pagina, anoObra: anoObra || null, anoPagina: anoPagina || null,
      revid: Number(revid) || null, importadoEm: Number(importadoEm) || null,
    }
  })
}

/* as páginas cujo ano ainda não se sabe (nem no índice, nem guardado no aparelho) */
export const paginasSemAno = (vinculos, guardados = {}) =>
  [...new Set(vinculos.filter((v) => !v.anoPagina && !(v.pagina in guardados)).map((v) => v.pagina))]

/* junta os anos lidos da wiki (guardados: { título: ano | null }) */
export const comAnos = (vinculos, guardados = {}) =>
  vinculos.map((v) => (v.anoPagina || !(v.pagina in guardados) ? v : { ...v, anoPagina: guardados[v.pagina] || null }))

/* suspeito: os dois anos conhecidos e a mais de 1 de distância */
export const vinculoSuspeito = (v) => Boolean(v.anoObra && v.anoPagina && Math.abs(Number(v.anoObra) - Number(v.anoPagina)) > 1)

/* → { suspeitos (mais distantes primeiro), conferidos, semAnoObra, semAnoPagina } */
export function resumoDosVinculos(vinculos = []) {
  const suspeitos = vinculos.filter(vinculoSuspeito)
    .sort((a, b) => Math.abs(b.anoObra - b.anoPagina) - Math.abs(a.anoObra - a.anoPagina) || a.pagina.localeCompare(b.pagina))
  return {
    suspeitos,
    conferidos: vinculos.filter((v) => v.anoObra && v.anoPagina).length,
    semAnoObra: vinculos.filter((v) => !v.anoObra).length,
    semAnoPagina: vinculos.filter((v) => v.anoObra && !v.anoPagina).length,
  }
}
