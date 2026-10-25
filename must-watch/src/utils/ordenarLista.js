/*
 * Ordenar uma lista (Listas → abrir a lista → "Ordenar"). Só regra; testes em tests/ordenar-lista.test.mjs.
 *
 *   manual      a ordem da própria lista (a numeração dela, ou a ordem em que os títulos entraram)
 *   adicionado  pela data em que o título entrou na lista (entrada.adicionado)
 *   ano/título  pelo ano e pelo nome
 *   notas       IMDb, Rotten Tomatoes e Metacritic — do plano pago (recurso 'ordenarPorNota',
 *               utils/planos.js). As do Rotten e do Metacritic entram no título quando a página
 *               dele é aberta (completarEntrada, utils/listas.js); quem não tem a nota vai pro fim.
 *
 * A escolha é de quem olha, por lista, e vai com a conta: config.aparencia.ordemListas[listaId]
 * (o objeto `aparencia` já sincroniza inteiro). "manual" não é guardado.
 */
export const ORDEM_PADRAO = 'manual'
export const RECURSO_NOTAS = 'ordenarPorNota'

const numero = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const texto = (v) => String(v || '').trim()

export const ORDENS_LISTA = [
  { id: 'manual', rotulo: 'Ordem manual', curto: 'Manual' },
  { id: 'adicionado-desc', rotulo: 'Adicionado: mais recentes', curto: 'Adicionados recentes', valor: (i) => numero(i.adicionado), desc: true },
  { id: 'adicionado-asc', rotulo: 'Adicionado: mais antigos', curto: 'Adicionados antigos', valor: (i) => numero(i.adicionado) },
  { id: 'ano-desc', rotulo: 'Ano: mais recentes primeiro', curto: 'Ano ↓', valor: (i) => numero(i.ano), desc: true },
  { id: 'ano-asc', rotulo: 'Ano: mais antigos primeiro', curto: 'Ano ↑', valor: (i) => numero(i.ano) },
  { id: 'titulo-asc', rotulo: 'Título A → Z', curto: 'A → Z', valor: (i) => texto(i.titulo) || null },
  { id: 'titulo-desc', rotulo: 'Título Z → A', curto: 'Z → A', valor: (i) => texto(i.titulo) || null, desc: true },
  { id: 'nota-imdb', rotulo: 'Nota do IMDb', curto: 'IMDb', valor: (i) => numero(i.nota), desc: true, recurso: RECURSO_NOTAS },
  { id: 'nota-rt', rotulo: 'Rotten Tomatoes', curto: 'Rotten Tomatoes', valor: (i) => numero(i.rt), desc: true, recurso: RECURSO_NOTAS },
  { id: 'nota-metacritic', rotulo: 'Metacritic', curto: 'Metacritic', valor: (i) => numero(i.metacritic), desc: true, recurso: RECURSO_NOTAS },
]
const porId = new Map(ORDENS_LISTA.map((o) => [o.id, o]))

export const ordemValida = (id) => (porId.has(id) ? id : ORDEM_PADRAO)
export const infoDaOrdem = (id) => porId.get(ordemValida(id))

/* a ordem que vale: a escolhida, se o plano deixa (`pode(recurso)`); senão a manual */
export function ordemAplicada(escolhida, pode = () => true) {
  const o = infoDaOrdem(escolhida)
  return !o.recurso || pode(o.recurso) ? o.id : ORDEM_PADRAO
}

const comparaTexto = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

/* → nova lista ordenada (a original não muda). Sem o valor = no fim; empate = a ordem manual. */
export function ordenarItens(itens = [], ordem = ORDEM_PADRAO) {
  const o = infoDaOrdem(ordem)
  const lista = Array.isArray(itens) ? itens : []
  if (!o.valor) return lista
  return lista
    .map((item, i) => ({ item, i, v: o.valor(item) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1
      const c = typeof a.v === 'string' ? comparaTexto.compare(a.v, b.v) : a.v - b.v
      return (o.desc ? -c : c) || a.i - b.i
    })
    .map((x) => x.item)
}

/* config.aparencia com a ordem desta lista trocada ("manual" sai do mapa) */
export function comOrdemDaLista(aparencia = {}, listaId, ordem) {
  const { [listaId]: _antiga, ...outras } = aparencia?.ordemListas || {}
  const id = ordemValida(ordem)
  return { ...aparencia, ordemListas: id === ORDEM_PADRAO ? outras : { ...outras, [listaId]: id } }
}
