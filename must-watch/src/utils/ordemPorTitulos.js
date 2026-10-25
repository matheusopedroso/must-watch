/*
 * "Mais títulos" ou "Nome A → Z": a ordem das grades de Dubladores e Estúdios. Padrão: quem tem
 * mais títulos (`obras`) primeiro — as vozes e casas conhecidas abrem a grade; empate pelo nome.
 * Só regra; testes em tests/ordem-por-titulos.test.mjs.
 */
export const ORDENS_POR_TITULOS = [
  { id: 'titulos', rotulo: 'Mais títulos', icone: 'trofeu' },
  { id: 'nome', rotulo: 'Nome A → Z', icone: 'az' },
]

const porNome = (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')

/* → nova lista (a original não muda) */
export function ordenarPorTitulos(lista = [], ordem = 'titulos') {
  const copia = [...(lista || [])]
  return ordem === 'nome' ? copia.sort(porNome) : copia.sort((a, b) => (b.obras || 0) - (a.obras || 0) || porNome(a, b))
}

/* as opções do modal "Ordenar" (ModalAcoes), com a escolhida marcada */
export const opcoesDeOrdemPorTitulos = (atual) => ORDENS_POR_TITULOS.map((o) => ({ ...o, ativa: o.id === atual }))
