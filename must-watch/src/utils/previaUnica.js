/*
 * A prévia única das fontes (22/12/2026, Importar dublagem): as linhas da wiki, do DubLanet, do AniList e da ficha
 * colada, juntas por ator (ou, sem ator, pela linha), e o que cada grupo muda no que já está cadastrado.
 * Só regra; quem usa: composables/usePreviaDaImportacao.js. Testes: tests/previa-unica.test.mjs.
 * Design: docs/superpowers/specs/2026-12-22-previa-unica-design.md
 *   linha: a da prévia do motor (utils/motorDeImportacao.js → linhaDaPrevia) com `fonteId` ('wiki' | 'dublanet' | …)
 * O mesmo ator pode ter VÁRIAS linhas numa fonte (Akemi Okamura: Nami e Aphelandra): as fontes são comparadas pela
 * união das pessoas de cada uma, e a fonte escolhida entra com todas as linhas dela.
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
const muda = (l) => l.situacao === 'novo' || l.situacao === 'soma'

/*
 * A voz da fonte não é a cadastrada: o ator já tem voz e nenhuma das pessoas da linha está entre elas (cadastrado X,
 * a fonte diz Y). Vem desmarcada, com aviso (decisão do usuário, 22/12: a voz cadastrada vence) — numa redublagem,
 * marque você.
 */
export const conflitaComCadastrado = (l) => Boolean(l?.ator && l.existentes?.length && l.dubladores?.length
  && !l.existentes.some((e) => l.dubladores.some((d) => mesmoDublador(e, d))))

/* o que a linha faz: entra (ator sem voz), outra-voz (uma voz a mais, ou diferente, num ator que já tinha), completa
   (estúdio, temporada, nome do personagem), igual (nada) ou sem-ator */
export function acaoDaLinha(l) {
  if (!l?.ator || l.situacao === 'sem-ator') return 'sem-ator'
  if (l.situacao === 'igual') return 'igual'
  if (l.situacao === 'soma') return l.novos?.length && l.existentes?.length ? 'outra-voz' : 'completa'
  return 'entra'
}
const PESO_DA_ACAO = { entra: 0, 'outra-voz': 1, completa: 2, 'sem-ator': 3, igual: 4 }

export const chaveDoGrupo = (l) => (l?.ator?.id ? `a:${l.ator.id}` : `p:${idDaPendencia(l?.linha) || l?.id}`)

// as pessoas de uma fonte no grupo (todas as linhas dela) e as mesmas pessoas em duas fontes (a ordem não importa)
const pessoasDe = (linhas) => linhas.flatMap((l) => l.dubladores || []).filter((d, i, todos) => todos.findIndex((x) => mesmoDublador(x, d)) === i)
const mesmasPessoas = (x, y) => x.length === y.length && x.every((d) => y.some((e) => mesmoDublador(d, e)))

/*
 * → [{ chave, linhas (por prioridade), porFonte: { [fonteId]: [linha] }, fonteEscolhida, mostrar (as linhas que a
 *      tela mostra), principal, fontes, concorda, diverge, acao }] na ordem em que apareceram.
 * A fonte escolhida: a primeira, pela prioridade, que muda algo (a wiki igual e o DubLanet completando: o DubLanet);
 * sem mudança, a de maior prioridade.
 */
export function agruparLinhas(linhas = []) {
  const grupos = new Map()
  for (const l of linhas) {
    const chave = chaveDoGrupo(l)
    if (!grupos.has(chave)) grupos.set(chave, [])
    grupos.get(chave).push(l)
  }
  return [...grupos.entries()].map(([chave, doGrupo]) => {
    const ordenadas = [...doGrupo].sort(porPrioridade)
    const fontes = [...new Set(ordenadas.map((l) => l.fonteId))]
    const porFonte = Object.fromEntries(fontes.map((f) => [f, ordenadas.filter((l) => l.fonteId === f)]))
    const fonteEscolhida = fontes.find((f) => porFonte[f].some(muda)) || fontes[0]
    const varias = fontes.length > 1
    const pessoas = pessoasDe(porFonte[fonteEscolhida])
    const concorda = varias && fontes.every((f) => mesmasPessoas(pessoasDe(porFonte[f]), pessoas))
    const daEscolhida = porFonte[fonteEscolhida]
    const acao = daEscolhida.map(acaoDaLinha).sort((a, b) => PESO_DA_ACAO[a] - PESO_DA_ACAO[b])[0]
    return {
      chave, linhas: ordenadas, porFonte, fonteEscolhida, fontes, concorda, diverge: varias && !concorda, acao,
      principal: daEscolhida[0],
      mostrar: varias && concorda ? daEscolhida : ordenadas,
    }
  })
}

/*
 * A marcação padrão (decisão do usuário, 22/12): a voz cadastrada vence — a linha que conflita com ela vem desmarcada;
 * fontes concordando → só as linhas da fonte escolhida (a mesma voz não entra duas vezes); divergindo → nenhuma se
 * alguma fonte já traz a voz cadastrada, senão as da fonte escolhida. Linha de uma fonte só: como o motor marcou.
 *   soGrupos: Set de chaves — só estes grupos são remarcados ("+ Fonte" não desfaz o que você marcou nos outros)
 * → cópias das linhas
 */
export function marcarPadrao(linhas = [], { soGrupos = null } = {}) {
  const marcar = new Map()
  for (const g of agruparLinhas(linhas)) {
    if (soGrupos && !soGrupos.has(g.chave)) continue
    const temCadastrada = g.linhas.some((l) => l.existentes?.length && !conflitaComCadastrado(l))
    for (const l of g.linhas) {
      if (conflitaComCadastrado(l)) { marcar.set(l.id, false); continue }
      if (g.fontes.length < 2) continue
      const daEscolhida = l.fonteId === g.fonteEscolhida
      marcar.set(l.id, daEscolhida && muda(l) && l.jeito !== 'homonimo' && !(g.diverge && temCadastrada))
    }
  }
  return linhas.map((l) => (marcar.has(l.id) && marcar.get(l.id) !== l.marcada ? { ...l, marcada: marcar.get(l.id) } : l))
}

/* as linhas sem ator, uma por grupo (a da fonte de maior prioridade), fora as que outra linha já resolveu: a mesma
   pendência não é guardada duas vezes, nem a que acabou de ganhar ator */
export function pendenciasUnicas(linhas = []) {
  const resolvidas = new Set(linhas.filter((l) => l.ator).map((l) => idDaPendencia(l.linha)).filter(Boolean))
  return agruparLinhas(linhas.filter((l) => l.situacao === 'sem-ator'))
    .map((g) => g.linhas[0])
    .filter((l) => !resolvidas.has(idDaPendencia(l.linha)))
}

/* as seções da tela: o que muda, o que fica sem ator e o que já está igual (recolhido) */
export function secoesDaPrevia(grupos = []) {
  const mudaAlgo = (g) => ['entra', 'outra-voz', 'completa'].includes(g.acao) || (g.diverge && g.linhas.some((l) => muda(l)))
  const comMudanca = grupos.filter(mudaAlgo)
  const semAtor = grupos.filter((g) => !mudaAlgo(g) && g.acao === 'sem-ator')
  const iguais = grupos.filter((g) => !mudaAlgo(g) && g.acao !== 'sem-ator')
  return { muda: comMudanca, semAtor, iguais }
}
