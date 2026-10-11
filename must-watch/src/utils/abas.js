/*
 * A navegação por teclado das abas (components/Abas.vue), fora do componente para poder testar
 * sem DOM. Padrão ARIA de "ativação automática": a seta já troca de aba, não só move o foco.
 *
 * Devolve o índice de destino, ou null quando a tecla não é de navegação.
 * As setas dão a volta (da última para a primeira) — é o que o padrão recomenda para tablist.
 */
export function proximaAba(tecla, indiceAtual, total) {
  if (!total) return null
  const atual = indiceAtual < 0 || indiceAtual >= total ? 0 : indiceAtual
  if (tecla === 'ArrowRight') return (atual + 1) % total
  if (tecla === 'ArrowLeft') return (atual - 1 + total) % total
  if (tecla === 'Home') return 0
  if (tecla === 'End') return total - 1
  return null
}
