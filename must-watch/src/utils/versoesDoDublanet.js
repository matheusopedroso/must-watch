/*
 * A versão de um tópico do DubLanet numa obra que JÁ tem dublagem (15/12/2026: o lote das versões,
 * functions/completarDublanet.js → planoDaVersao). Dois cuidados, vistos no plano de Buffy e Schitt's Creek:
 *
 * 1. A MESMA dublagem com outro nome de estúdio (a wiki diz Tecniart, o DubLanet diz VSI Civisa): sem isso, viraria
 *    uma 3ª versão repetida. Se o estúdio não casa com nenhuma versão gravada, mas as vozes casam (3+ atores com o
 *    mesmo dublador, 70%+ dos que têm voz nela), o tópico É aquela versão.
 * 2. A versão do tópico já existe na obra: o ator que já tem voz NELA e para quem o tópico traz outro nome é uma
 *    DIVERGÊNCIA (wiki × DubLanet), não uma voz nova — fica de fora (o Completar com o DubLanet anota essas).
 *
 *   linhas: as do motor (utils/motorDeImportacao.js: { ator, existentes, dubladores, novos, situacao })
 * Só regra; testes em tests/versoes-do-dublanet.test.mjs.
 */
import { juntarFichas, normalizarFicha } from '@/utils/fichaDublagem'
import { versoesDoDublador } from '@/utils/versoesDublagem'
import { mesmoDublador } from '@/utils/listaImportacao'

export const MINIMO_DE_VOZES_IGUAIS = 3
export const PARTE_DE_VOZES_IGUAIS = 0.7

/* → { ficha (a do tópico, com o estúdio da versão gravada quando é ela), alvo: id da versão gravada | null } */
export function versaoAlvoNaObra(linhas = [], fichaAtual = null, fichaVinda = null) {
  const atuais = normalizarFicha(fichaAtual).versoes
  const vinda = normalizarFicha(fichaVinda).versoes
  if (!atuais.length || vinda.length !== 1) return { ficha: fichaVinda, alvo: null }
  // pelo estúdio (e o ano), como a importação soma as fichas
  const { mapa } = juntarFichas({ versoes: atuais }, { versoes: vinda })
  const destino = mapa[vinda[0].id]
  if (atuais.some((v) => v.id === destino)) return { ficha: fichaVinda, alvo: destino }
  // pelas vozes: a versão gravada em que o tópico traz as mesmas pessoas
  let melhor = null
  for (const v of atuais) {
    let iguais = 0
    let comVoz = 0
    for (const l of linhas) {
      if (!l?.ator || !l.existentes?.length || !l.dubladores?.length) continue
      const naVersao = l.existentes.filter((e) => versoesDoDublador(e, atuais).includes(v.id))
      if (!naVersao.length) continue
      comVoz++
      if (naVersao.some((e) => l.dubladores.some((d) => mesmoDublador(e, d)))) iguais++
    }
    if (iguais >= MINIMO_DE_VOZES_IGUAIS && iguais / comVoz >= PARTE_DE_VOZES_IGUAIS && (!melhor || iguais > melhor.iguais)) melhor = { v, iguais }
  }
  if (!melhor) return { ficha: fichaVinda, alvo: null }
  const { id, ...resto } = vinda[0]
  return { ficha: { versoes: [{ ...resto, id, estudio: melhor.v.estudio, ano: melhor.v.ano || resto.ano }] }, alvo: melhor.v.id }
}

/* as linhas seguras sem as divergências: o ator que já tem voz na versão alvo não ganha uma segunda nela */
export function semDivergenciasNaVersao(seguras = [], alvo = null, fichaAtual = null) {
  if (!alvo) return seguras
  const atuais = normalizarFicha(fichaAtual).versoes
  return seguras.filter((l) => l.situacao !== 'soma' || !l.existentes?.some((e) => versoesDoDublador(e, atuais).includes(alvo)))
}
