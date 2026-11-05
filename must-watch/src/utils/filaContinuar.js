/*
 * A fila do "Continuar assistindo", na parte que dá para decidir SEM consultar nada.
 *
 * O problema que isto resolve: a faixa mostra no máximo MAX_ITENS cartões, mas o componente
 * resolvia TODOS os candidatos antes de cortar — e cada série resolvida custa duas consultas
 * ao TMDB (resumo da série + episódios da temporada). Como `episodiosVistos` só cresce, o
 * preço de abrir a Início subia junto: quem acompanha 80 séries pagava 160 consultas para ver
 * 30 cartões, e 130 delas iam para o lixo.
 *
 * A saída é que a DATA de cada candidato — que é o único critério de ordenação da faixa — já
 * está no aparelho antes de qualquer consulta: vem dos episódios vistos, do histórico e do
 * progresso do Trakt. Dá para ordenar e cortar primeiro, e só então resolver os 30 que têm
 * chance de aparecer.
 *
 * Cortar cada fonte em MAX_ITENS é seguro: os 30 mais recentes do total só podem estar entre
 * os 30 mais recentes de cada fonte.
 *
 * Testes em tests/fila-continuar.test.mjs.
 */

/*
 * A data que vale para um item do histórico. Maior entre o Trakt (`ultimaAssistidaEm`) e o
 * app (`quando`): com "||", um título marcado hoje pelo app ficava com a data antiga do Trakt.
 * Um filme visto de novo (`revisoes`, utils/revisoes.js) vale pela vez mais recente.
 */
export function carimboDeItem(item) {
  const revisoes = Array.isArray(item?.revisoes) ? item.revisoes.map(Number).filter((n) => n > 0) : []
  return (
    Math.max(Number(item?.ultimaAssistidaEm || 0), Number(item?.quando || 0), ...revisoes)
    || Number(item?.adicionado || 0)
    || Number(item?.atualizadoEm || 0)
  )
}

/*
 * A data de uma série agrupada por episódios vistos. Tem de ser a MESMA conta que o cartão vai
 * usar depois de resolver, senão o corte deixaria de fora uma série que apareceria no topo:
 * o episódio mais recente, a data da série no histórico e, se o Trakt diz que ela ficou pausada
 * depois disso, o momento da pausa.
 */
export function dataDoGrupo(grupo, registroHistorico = null, progressoDoItem = null) {
  const episodios = (grupo?.episodios || []).map((e) => Number(e?.quando || 0))
  return Math.max(
    0,
    ...episodios,
    registroHistorico ? carimboDeItem(registroHistorico) : 0,
    Number(progressoDoItem?.pausadoEm || 0),
  )
}

/*
 * Os `maximo` mais recentes, pela data que `quando` devolver. Empate pelo que veio antes, para
 * a faixa não dançar entre duas aberturas com o mesmo histórico.
 */
export function maisRecentes(lista, quando, maximo) {
  return [...(lista || [])]
    .map((valor, ordem) => ({ valor, ordem, data: Number(quando(valor) || 0) }))
    .sort((a, b) => b.data - a.data || a.ordem - b.ordem)
    .slice(0, maximo)
    .map((x) => x.valor)
}
