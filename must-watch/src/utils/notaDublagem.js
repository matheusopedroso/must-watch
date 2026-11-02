/*
 * Nota da dublagem: junto da avaliação do título, a pessoa pode dar de meia a 5 estrelas (de meia
 * em meia) só para a dublagem (ou deixar em branco: "não vi dublado"). As antigas eram inteiros de
 * 1 a 5 e continuam valendo. Fica no mesmo documento da avaliação
 * (avaliacoesPublicas/{obra}/itens/{uid}.notaDublagem) — nenhuma leitura a mais.
 * Testes em tests/nota-dublagem.test.mjs.
 */
export const NOTAS_DUBLAGEM = [
  { valor: 1, rotulo: 'Ruim' },
  { valor: 2, rotulo: 'Fraca' },
  { valor: 3, rotulo: 'Ok' },
  { valor: 4, rotulo: 'Boa' },
  { valor: 5, rotulo: 'Excelente' },
]

/* de 0,5 a 5, de meia em meia, ou null */
export const notaDublagemValida = (valor) => {
  const n = Number(valor)
  return valor !== null && valor !== '' && Number.isInteger(n * 2) && n >= 0.5 && n <= 5 ? n : null
}

/* "Boa" (a meia estrela arredonda para cima: 3,5 → Boa) */
export const rotuloNotaDublagem = (valor) => {
  const n = notaDublagemValida(valor)
  return n === null ? '' : NOTAS_DUBLAGEM.find((x) => x.valor === Math.ceil(n))?.rotulo || ''
}

/* das avaliações visíveis, as que deram nota à dublagem → { media (1 casa) | null, total } */
export function mediaDaDublagem(avaliacoes = []) {
  const notas = avaliacoes.filter((a) => !a?.oculto).map((a) => notaDublagemValida(a?.notaDublagem)).filter((n) => n !== null)
  if (!notas.length) return { media: null, total: 0 }
  return { media: Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10, total: notas.length }
}

/* "4,6" */
export const mediaComVirgula = (media) => (media === null || media === undefined ? '' : Number(media).toFixed(1).replace('.', ','))
