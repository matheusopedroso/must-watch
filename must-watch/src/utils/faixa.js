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

/*
 * As medidas de uma faixa feita de CARTÕES (TrilhoComSetas + CartaoMidia): "Mais deste
 * elenco", "Títulos relacionados", temas e a coleção, na página do título.
 *
 * As contagens são as da Início (FaixaTitulos.vue), que crescem com a tela pelas variáveis
 * --faixa-posteres (5, 6 ou 8 por vez) e --faixa-cenas (3, 4 ou 5) de assets/base/_variaveis.scss;
 * no tablet 4 pôsteres ou 2 cenas; no celular 2 pôsteres e a ponta do 3º, ou 1 cena e meia. A
 * página do título usa a mesma largura da Início, então as duas mostram o mesmo tanto.
 * Em cena o cartão é 16:9 (cabe menos e cada um é mais largo), e por isso o `sizes` muda junto —
 * senão o navegador baixaria a imagem no tamanho de um pôster.
 *
 * As larguras saem em porcentagem do trilho, com o espaço de 16px entre cartões, como na Início.
 */
const porVez = (n, espaco = 16) => `calc((100% - (${n} - 1) * ${espaco}px) / ${n})`

export const MEDIDAS_DA_FAIXA = {
  poster: {
    largura: porVez('var(--faixa-posteres)'),
    larguraMedia: porVez(4),
    larguraMovel: 'calc((100% - 2 * 16px) / 2.4)',
    sizes: '(max-width: 560px) 40vw, (max-width: 899px) 24vw, (max-width: 1199px) 19vw, (max-width: 1599px) 16vw, 190px',
  },
  cena: {
    largura: porVez('var(--faixa-cenas)'),
    larguraMedia: porVez(2),
    larguraMovel: 'calc((100% - 16px) / 1.5)',
    sizes: '(max-width: 560px) 62vw, (max-width: 899px) 48vw, (max-width: 1199px) 32vw, (max-width: 1599px) 24vw, 300px',
  },
}

export const medidasDaFaixa = (formato) => MEDIDAS_DA_FAIXA[formato] || MEDIDAS_DA_FAIXA.poster

/*
 * O formato que uma faixa (ou grade) de cartões deve usar. É sempre UM para a lista inteira:
 * misturar 2:3 com 16:9 na mesma linha faz a linha ficar com a altura do mais alto, e os
 * cartões deitados sobram com um buraco embaixo.
 */
export function formatoDosCartoes(lista, aparencia) {
  return aparencia?.cartao === 'cena' && temCenasSuficientes(lista) ? 'cena' : 'poster'
}
