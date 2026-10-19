/*
 * Nota da dublagem: junto da avaliação do título, a pessoa pode dar de 1 a 5 só para a dublagem
 * (ou deixar em branco: "não vi dublado"). Fica no mesmo documento da avaliação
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

/* 1 a 5 (inteiro) ou null */
export const notaDublagemValida = (valor) => {
  const n = Number(valor)
  return valor !== null && valor !== '' && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}

export const rotuloNotaDublagem = (valor) => NOTAS_DUBLAGEM.find((n) => n.valor === notaDublagemValida(valor))?.rotulo || ''

/* das avaliações visíveis, as que deram nota à dublagem → { media (1 casa) | null, total } */
export function mediaDaDublagem(avaliacoes = []) {
  const notas = avaliacoes.filter((a) => !a?.oculto).map((a) => notaDublagemValida(a?.notaDublagem)).filter((n) => n !== null)
  if (!notas.length) return { media: null, total: 0 }
  return { media: Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10, total: notas.length }
}

/* "4,6" */
export const mediaComVirgula = (media) => (media === null || media === undefined ? '' : Number(media).toFixed(1).replace('.', ','))
