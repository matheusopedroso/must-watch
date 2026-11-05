/*
 * Atalhos de teclado na página do episódio (no PC): ← o anterior, → o próximo, V marca/desmarca
 * como visto. Só a regra (qual atalho a tecla é, ou nenhum); quem age é a EpisodioView.
 * Ficam quietos quando a tecla é de outra coisa: digitando num campo, com um modal aberto (a
 * galeria usa ← → para trocar de imagem), em grupos que andam com as setas (abas, segmentos,
 * listas) ou com Ctrl/Alt/Shift/Cmd (os atalhos do navegador).
 *
 *   atalhoDoEpisodio(evento, { haModal }) → 'anterior' | 'proximo' | 'visto' | null
 *
 * Testes em tests/atalhos-episodio.test.mjs.
 */
const QUEM_USA_AS_TECLAS = [
  'input', 'textarea', 'select', '[contenteditable]:not([contenteditable="false"])',
  '[role="tablist"]', '[role="radiogroup"]', '[role="listbox"]', '[role="slider"]', '[role="menu"]',
  '[role="list"]', '[role="dialog"]',
].join(', ')

const TECLAS = { ArrowLeft: 'anterior', ArrowRight: 'proximo', v: 'visto', V: 'visto' }

export function atalhoDoEpisodio(evento, { haModal = false } = {}) {
  if (!evento || haModal || evento.defaultPrevented || evento.repeat) return null
  if (evento.altKey || evento.ctrlKey || evento.metaKey || evento.shiftKey) return null
  const alvo = evento.target
  if (alvo?.isContentEditable || alvo?.closest?.(QUEM_USA_AS_TECLAS)) return null
  return TECLAS[evento.key] || null
}
