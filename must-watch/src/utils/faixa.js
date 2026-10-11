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
 * elenco", "Títulos relacionados" e a coleção, na página do título.
 *
 * As contagens são as mesmas de FaixaTitulos.vue — 5 pôsteres por vez, ou 3 cenas — porque as
 * duas faixas aparecem na mesma tela e ficaria estranho uma mostrar 5 e a outra 3 do mesmo
 * jeito. Em cena o cartão é 16:9: cabe menos por linha e cada um fica bem mais largo, e por
 * isso o `sizes` muda junto — senão o navegador baixaria a imagem no tamanho de um pôster.
 *
 * As larguras saem em porcentagem do trilho (e não em px) para a conta bater com o espaço de
 * 16px entre cartões, como na Home.
 */
export const MEDIDAS_DA_FAIXA = {
  poster: {
    largura: '210px',
    larguraMedia: '',
    larguraMovel: '150px',
    sizes: '(max-width: 560px) 150px, 210px',
  },
  cena: {
    largura: 'calc((100% - 2 * 16px) / 3)',
    larguraMedia: 'calc((100% - 16px) / 2)',
    larguraMovel: 'calc((100% - 16px) / 1.5)',
    sizes: '(max-width: 560px) 62vw, (max-width: 899px) 48vw, 340px',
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
