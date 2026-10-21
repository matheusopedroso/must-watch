/*
 * Triagem das filas do admin (Relatos, Sugestões, Remoções, pedidos dos Editores): andar pela
 * lista e resolver pelo teclado, e marcar vários para resolver de uma vez.
 *   J ou ↓ desce · K ou ↑ sobe · X marca · A aprova/resolve · R recusa/arquiva · Esc desmarca tudo
 * Só regra, sem tela: composables/useTriagem.js liga isto ao teclado. Testes em tests/triagem.test.mjs.
 */
const TECLAS = {
  j: 'descer', arrowdown: 'descer',
  k: 'subir', arrowup: 'subir',
  x: 'marcar',
  a: 'a',
  r: 'r',
  escape: 'limpar',
}

/* a tecla → o que fazer (null = não é com a triagem). Digitando num campo ou com Ctrl/⌘/Alt, nada. */
export function acaoDaTecla(evento = {}) {
  if (evento.ctrlKey || evento.metaKey || evento.altKey) return null
  const alvo = evento.target || {}
  const tag = String(alvo.tagName || '').toLowerCase()
  if (['input', 'textarea', 'select'].includes(tag) || alvo.isContentEditable) return null
  return TECLAS[String(evento.key || '').toLowerCase()] || null
}

/* o próximo item com o foco (preso entre o primeiro e o último; -1 = nenhum ainda) */
export function proximoIndice(atual, total, passo) {
  if (!total) return -1
  if (atual < 0) return passo > 0 ? 0 : total - 1
  return Math.min(total - 1, Math.max(0, atual + passo))
}

/* em quem a ação vale: os marcados, se houver; senão, o que está com o foco */
export function alvosDaAcao(itens = [], marcados = new Set(), foco = -1, chave = 'id') {
  if (marcados.size) return itens.filter((i) => marcados.has(i[chave]))
  return foco >= 0 && itens[foco] ? [itens[foco]] : []
}
