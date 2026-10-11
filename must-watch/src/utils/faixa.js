/*
 * A regra de formato de uma faixa de títulos, fora do composable para poder testar sem Vue.
 *
 * Quem decide pôster × cena é a faixa inteira, não o cartão: a faixa é uma grade de colunas
 * iguais, e misturar 2:3 com 16:9 na mesma linha fica torto. Então ela só vira cena se a maior
 * parte dos títulos tiver mesmo uma cena. É isso que mantém o "Com a voz de…" em pôster — o
 * documento de destaques (functions/destaques.js) só guarda pôster, e uma fileira de pôsteres
 * espremidos num quadro 16:9 seria pior do que a faixa de pôsteres que ela já é.
 *
 * Testes em tests/faixa-midias.test.mjs.
 */

/* a partir de quanto da faixa precisa ter cena para ela virar uma faixa de cena */
export const MINIMO_COM_CENA = 2 / 3

export function temCenasSuficientes(lista) {
  if (!Array.isArray(lista) || !lista.length) return false
  return lista.filter((m) => m?.fundo).length / lista.length >= MINIMO_COM_CENA
}
