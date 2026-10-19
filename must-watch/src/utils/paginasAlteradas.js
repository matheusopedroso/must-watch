/*
 * Admin → Auditoria → "Páginas que mudaram na wiki": a página de onde veio a dublagem foi editada
 * depois da importação? Compara a edição gravada na importação (revid; nas antigas, a data,
 * importadoEm) com a última edição de cada página, lida da wiki 50 por consulta.
 * O que já foi reimportado (ou dispensado) fica guardado no aparelho pela edição vista: só volta a
 * aparecer se a página for editada de novo. Testes em tests/paginas-alteradas.test.mjs.
 */
import { WIKI_BASE } from '@/utils/fontes'

export const CHAVE_EDICOES_VISTAS = 'mustwatch:wiki-edicoes-vistas'      // { chave da obra: revid visto }
export const CHAVE_PAGINAS_ALTERADAS = 'mustwatch:wiki-paginas-alteradas' // a última conferência (resultado)
export const LIMITE_GUARDADAS = 1000

/* as páginas a consultar (sem repetir), em blocos de 50 */
export function blocosDePaginas(vinculos = [], tamanho = 50) {
  const paginas = [...new Set(vinculos.map((v) => v.pagina).filter(Boolean))]
  const blocos = []
  for (let i = 0; i < paginas.length; i += tamanho) blocos.push(paginas.slice(i, i + tamanho))
  return blocos
}

/* 'mudou' | 'igual' | 'sem-referencia' (nem revid nem data gravados) | 'sem-pagina' (não existe mais) */
export function situacaoDoVinculo(v, edicao) {
  if (!edicao) return 'sem-pagina'
  if (v.revid && edicao.revid) return edicao.revid === v.revid ? 'igual' : 'mudou'
  if (v.importadoEm && edicao.em) return edicao.em > v.importadoEm ? 'mudou' : 'igual'
  return 'sem-referencia'
}

/* robôs da wiki (manutenção, categorias): a mudança quase nunca é na dublagem */
export const edicaoDeRobo = (edicao) => /bot\b/i.test(String(edicao?.usuario || ''))

/* reimportada ou dispensada nesta edição: não precisa aparecer */
const jaVista = (v, vistos) => Boolean(v.edicao?.revid) && vistos[v.chave] === v.edicao.revid

/*
 * vinculos: lerVinculos(indices/vinculosWiki); edicoes: Map(título → { revid, em, usuario, comentario });
 * consultadas: Set dos títulos que a wiki respondeu (bloco que falhou não vira "não existe mais").
 * → { alteradas (pessoas antes dos robôs, mais recentes primeiro), iguais, semReferencia, semPagina, naoLidas }
 */
export function compararEdicoes(vinculos = [], edicoes = new Map(), consultadas = new Set()) {
  const r = { alteradas: [], iguais: 0, semReferencia: 0, semPagina: 0, naoLidas: 0 }
  for (const v of vinculos) {
    if (!consultadas.has(v.pagina)) { r.naoLidas++; continue }
    const edicao = edicoes.get(v.pagina) || null
    const situacao = situacaoDoVinculo(v, edicao)
    if (situacao === 'mudou') r.alteradas.push({ ...v, edicao })
    else if (situacao === 'igual') r.iguais++
    else if (situacao === 'sem-referencia') r.semReferencia++
    else r.semPagina++
  }
  r.alteradas.sort((a, b) => Number(edicaoDeRobo(a.edicao)) - Number(edicaoDeRobo(b.edicao)) || (b.edicao.em || 0) - (a.edicao.em || 0))
  return r
}

/* a lista que aparece: sem as já vistas */
export const alteradasPendentes = (alteradas = [], vistos = {}) => alteradas.filter((v) => !jaVista(v, vistos))

/* o que fica guardado da conferência (cortado em LIMITE_GUARDADAS, as mais relevantes primeiro) */
export const resultadoParaGuardar = (r, em) => ({ ...r, em, cortadas: Math.max(0, r.alteradas.length - LIMITE_GUARDADAS), alteradas: r.alteradas.slice(0, LIMITE_GUARDADAS) })

/* os vistos que o índice já alcançou (a rotina regravou o revid novo) saem: o guardado não cresce sem fim */
export function vistosAtuais(vistos = {}, vinculos = []) {
  const doIndice = new Map(vinculos.map((v) => [v.chave, v.revid]))
  return Object.fromEntries(Object.entries(vistos).filter(([chave, revid]) => doIndice.get(chave) !== revid))
}

/* o que mudou na wiki: a diferença desde a edição importada; sem ela, o histórico da página */
export function linkDaMudanca(pagina, revid) {
  const titulo = encodeURIComponent(String(pagina || '').replace(/ /g, '_'))
  return revid ? `${WIKI_BASE}/index.php?title=${titulo}&diff=cur&oldid=${revid}` : `${WIKI_BASE}/index.php?title=${titulo}&action=history`
}

/* chamado depois de reimportar (modal Importar dublagem): esta edição da página já foi vista */
export function registrarEdicaoVista(chave, revid) {
  if (!chave || !revid) return
  try {
    const vistos = JSON.parse(localStorage.getItem(CHAVE_EDICOES_VISTAS) || '{}') || {}
    localStorage.setItem(CHAVE_EDICOES_VISTAS, JSON.stringify({ ...vistos, [chave]: revid }))
  } catch { /* sem armazenamento: a página só volta a aparecer na lista */ }
}
