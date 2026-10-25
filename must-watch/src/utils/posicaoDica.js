/*
 * Onde a dica (tooltip) aparece: em cima do elemento, centralizada; sem espaço em cima, embaixo;
 * sempre dentro da tela, com uma margem. Só a conta — o desenho e os eventos ficam em
 * diretivas/dicas.js. Testes em tests/posicao-dica.test.mjs.
 *
 *   alvo:  { left, top, width, height } do elemento (getBoundingClientRect)
 *   dica:  { width, height } da dica
 *   tela:  { width, height } da janela
 *   → { x, y, lado: 'cima' | 'baixo', seta } (x/y: o canto de cima à esquerda da dica; seta: onde a
 *     setinha fica, em px a partir da esquerda da dica, para continuar apontando para o elemento)
 */
export const DISTANCIA = 8
export const MARGEM = 8

export function posicaoDaDica(alvo, dica, tela) {
  const centro = alvo.left + alvo.width / 2
  const cabeEmCima = alvo.top - dica.height - DISTANCIA >= MARGEM
  const cabeEmbaixo = alvo.top + alvo.height + DISTANCIA + dica.height <= tela.height - MARGEM
  const lado = cabeEmCima || !cabeEmbaixo ? 'cima' : 'baixo'
  const y = lado === 'cima' ? alvo.top - dica.height - DISTANCIA : alvo.top + alvo.height + DISTANCIA
  const maxX = Math.max(MARGEM, tela.width - dica.width - MARGEM)
  const x = Math.min(Math.max(centro - dica.width / 2, MARGEM), maxX)
  const seta = Math.min(Math.max(centro - x, 12), dica.width - 12)
  return { x: Math.round(x), y: Math.round(Math.max(y, MARGEM)), lado, seta: Math.round(seta) }
}
