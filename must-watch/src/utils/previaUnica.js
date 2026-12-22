/*
 * A prévia única das fontes (22/12/2026, Importar dublagem): as linhas da wiki, do DubLanet, do AniList e da ficha
 * colada, juntas por ator (ou, sem ator, pela linha), e o que cada grupo muda no que já está cadastrado.
 * Só regra; quem usa: composables/usePreviaDaImportacao.js. Testes: tests/previa-unica.test.mjs.
 * Design: docs/superpowers/specs/2026-12-22-previa-unica-design.md
 *   linha: a da prévia do motor (utils/motorDeImportacao.js → linhaDaPrevia) com `fonteId` ('wiki' | 'dublanet' | …)
 */
import { mesmoDublador } from '@/utils/listaImportacao'
import { idDaPendencia } from '@/utils/pendenciasDublagem'

export const PRIORIDADE_DAS_FONTES = ['wiki', 'dublanet', 'anilist', 'ficha']
export const ROTULO_DA_FONTE = { wiki: 'Wiki', dublanet: 'DubLanet', anilist: 'AniList', ficha: 'Ficha colada' }
const ordem = (fonteId) => {
  const i = PRIORIDADE_DAS_FONTES.indexOf(fonteId)
  return i < 0 ? PRIORIDADE_DAS_FONTES.length : i
}
const porPrioridade = (a, b) => ordem(a.fonteId) - ordem(b.fonteId)

/* o que a linha faz: entra (ator sem voz), outra-voz (uma voz a mais num ator que já tinha), completa (estúdio,
   temporada, nome do personagem), igual (nada) ou sem-ator */
export function acaoDaLinha(l) {
  if (!l?.ator || l.situacao === 'sem-ator') return 'sem-ator'
  if (l.situacao === 'igual') return 'igual'
  if (l.situacao === 'soma') return l.novos?.length && l.existentes?.length ? 'outra-voz' : 'completa'
  return 'entra'
}

export const chaveDoGrupo = (l) => (l?.ator?.id ? `a:${l.ator.id}` : `p:${idDaPendencia(l?.linha) || l?.id}`)

// as mesmas pessoas nas duas linhas (a ordem não importa)
const mesmasPessoas = (a, b) => {
  const x = a.dubladores || []
  const y = b.dubladores || []
  return x.length === y.length && x.every((d) => y.some((e) => mesmoDublador(d, e)))
}

/* → [{ chave, linhas (por prioridade), principal, fontes, concorda, diverge, acao }] na ordem em que apareceram */
export function agruparLinhas(linhas = []) {
  const grupos = new Map()
  for (const l of linhas) {
    const chave = chaveDoGrupo(l)
    if (!grupos.has(chave)) grupos.set(chave, [])
    grupos.get(chave).push(l)
  }
  return [...grupos.entries()].map(([chave, doGrupo]) => {
    const ordenadas = [...doGrupo].sort(porPrioridade)
    const principal = ordenadas[0]
    const varias = new Set(ordenadas.map((l) => l.fonteId)).size > 1
    const concorda = varias && ordenadas.every((l) => mesmasPessoas(l, principal))
    return {
      chave,
      linhas: ordenadas,
      principal,
      fontes: [...new Set(ordenadas.map((l) => l.fonteId))],
      concorda,
      diverge: varias && !concorda,
      acao: acaoDaLinha(principal),
    }
  })
}

/*
 * A marcação padrão (decisão do usuário, 22/12): fontes concordando → só a de maior prioridade (a mesma voz não
 * entra duas vezes); divergindo → nenhuma se alguma já é a cadastrada ('igual'), senão a de maior prioridade;
 * uma fonte só → como o motor marcou. → cópias das linhas
 */
export function marcarPadrao(linhas = []) {
  const marcar = new Map()
  for (const g of agruparLinhas(linhas)) {
    if (g.fontes.length < 2) continue
    const alguemIgual = g.diverge && g.linhas.some((l) => l.situacao === 'igual')
    for (const l of g.linhas) marcar.set(l.id, !alguemIgual && l === g.principal && l.marcada !== false && ['novo', 'soma'].includes(l.situacao))
  }
  return linhas.map((l) => (marcar.has(l.id) ? { ...l, marcada: marcar.get(l.id) } : l))
}

/* as linhas sem ator, uma por grupo (a da fonte de maior prioridade): a mesma pendência não é guardada duas vezes */
export const pendenciasUnicas = (linhas = []) => agruparLinhas(linhas.filter((l) => l.situacao === 'sem-ator')).map((g) => g.principal)

/* as seções da tela: o que muda, o que fica sem ator e o que já está igual (recolhido) */
export function secoesDaPrevia(grupos = []) {
  const muda = grupos.filter((g) => ['entra', 'outra-voz', 'completa'].includes(g.acao) || (g.diverge && g.linhas.some((l) => l.situacao !== 'igual' && l.situacao !== 'sem-ator')))
  const semAtor = grupos.filter((g) => !muda.includes(g) && g.acao === 'sem-ator')
  const iguais = grupos.filter((g) => !muda.includes(g) && !semAtor.includes(g))
  return { muda, semAtor, iguais }
}
