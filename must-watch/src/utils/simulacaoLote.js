/*
 * "Simular" da importação em lote: as próximas páginas passam pela importação de verdade
 * (services/importacaoEmLote.js → importarPaginaDaWiki), mas a gravação só é MONTADA
 * (montarGravacoesDublagem, a mesma função da gravação real) e contada — nada vai ao banco.
 * Só regra; quem roda é composables/simularImportacaoLote.js. Testes em tests/simulacao-lote.test.mjs.
 *
 * A previsão usa o custo da franquia (utils/franquiaDiaria.js → custoDasGravacoes: cada dublador
 * também é espelhado pelo servidor) e diz quantas páginas cabem até a pausa das ferramentas.
 */
import { LIMITE_DA_IMPORTACAO, custoDasGravacoes } from '@/utils/franquiaDiaria'

export const PAGINAS_DA_SIMULACAO = 10

export const novaSimulacao = () => ({ paginas: 0, porStatus: {}, caminhos: [], obras: [], estudiosNovos: [], erros: [] })

/* uma página simulada: o status dela e as gravações que faria (caminhos 'colecao/doc') */
export function anotarPagina(sim, { status, chave = null, caminhos = [], estudios = [], erro = null }) {
  return {
    paginas: sim.paginas + 1,
    porStatus: { ...sim.porStatus, [status]: (sim.porStatus[status] || 0) + 1 },
    caminhos: [...sim.caminhos, ...caminhos],
    obras: chave && caminhos.length ? [...sim.obras, chave] : sim.obras,
    estudiosNovos: [...new Set([...sim.estudiosNovos, ...estudios])],
    erros: erro ? [...sim.erros, erro].slice(-5) : sim.erros,
  }
}

const colecao = (caminho) => String(caminho).split('/')[0]

/*
 * → { paginas, importariam, gravacoes, custo, porPagina, porColecao, dubladores, cabemHoje }
 *   custo: gravações na franquia (com o espelho do servidor); porPagina: o custo médio por página lida
 *   cabemHoje: páginas até a pausa (pausaEm − usoHoje); 0 quando já passou; null sem uso informado
 */
export function resumoDaSimulacao(sim, { usoHoje = null, pausaEm = LIMITE_DA_IMPORTACAO } = {}) {
  const caminhos = [...sim.caminhos, ...sim.estudiosNovos.map((id) => `estudios/${id}`)]
  const custo = custoDasGravacoes(caminhos)
  const porColecao = {}
  for (const c of caminhos) porColecao[colecao(c)] = (porColecao[colecao(c)] || 0) + 1
  const porPagina = sim.paginas ? custo / sim.paginas : 0
  const folga = usoHoje === null ? null : Math.max(0, pausaEm - usoHoje)
  return {
    paginas: sim.paginas,
    importariam: sim.porStatus.importado || 0,
    gravacoes: caminhos.length,
    custo,
    porPagina,
    porColecao,
    dubladores: new Set(caminhos.filter((c) => c.startsWith('dubladores/')).map((c) => c.split('/')[1])).size,
    cabemHoje: folga === null ? null : porPagina ? Math.floor(folga / porPagina) : null,
    passouDaPausa: folga === 0,
  }
}
