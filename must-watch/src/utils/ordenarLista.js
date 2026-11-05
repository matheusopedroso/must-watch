/*
 * Ordenar uma lista (Listas → abrir a lista → "Ordenar"). Só regra; testes em tests/ordenar-lista.test.mjs.
 *
 *   manual      a ordem da própria lista (a numeração dela, ou a ordem em que os títulos entraram)
 *   adicionado  pela data em que o título entrou na lista (entrada.adicionado)
 *   ano/título  pelo ano e pelo nome
 *   duração     mais curtos primeiro (entrada.duracao; quem não tem é completado ao escolher:
 *               composables/useDuracoesDaLista.js)
 *   notas       IMDb, Rotten Tomatoes e Metacritic — do plano pago (recurso 'ordenarPorNota',
 *               utils/planos.js). As do Rotten e do Metacritic entram no título quando a página
 *               dele é aberta (completarEntrada, utils/listas.js); quem não tem a nota vai pro fim.
 *
 * A escolha é de quem olha, por lista, e vai com a conta: config.aparencia.ordemListas[listaId]
 * (o objeto `aparencia` já sincroniza inteiro). A ordem padrão (a 1ª do catálogo) não é guardada.
 *
 * Cada ordem tem o `icone` (utils/icones.js) que aparece no modal "Ordenar".
 *
 * Três catálogos: ORDENS_LISTA (as listas e o Quero ver), ORDENS_BIBLIOTECA (Perfil → Filmes /
 * Séries, guardada como ordemListas['perfil-filmes'] / ['perfil-series']) e ORDENS_ESPECIAL (as
 * páginas especiais, na URL: ?ordem=ano-asc). As funções recebem o catálogo no fim; sem ele, o das listas.
 */
export const ORDEM_PADRAO = 'manual'
export const RECURSO_NOTAS = 'ordenarPorNota'

const numero = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const texto = (v) => String(v || '').trim()

export const ORDENS_LISTA = [
  { id: 'manual', icone: 'lista', rotulo: 'Ordem manual', curto: 'Manual' },
  { id: 'adicionado-desc', icone: 'relogio', rotulo: 'Adicionado: mais recentes', curto: 'Adicionados recentes', valor: (i) => numero(i.adicionado), desc: true },
  { id: 'adicionado-asc', icone: 'relogio', rotulo: 'Adicionado: mais antigos', curto: 'Adicionados antigos', valor: (i) => numero(i.adicionado) },
  { id: 'ano-desc', icone: 'calendario', rotulo: 'Ano: mais recentes primeiro', curto: 'Ano ↓', valor: (i) => numero(i.ano), desc: true },
  { id: 'ano-asc', icone: 'calendario', rotulo: 'Ano: mais antigos primeiro', curto: 'Ano ↑', valor: (i) => numero(i.ano) },
  { id: 'titulo-asc', icone: 'az', rotulo: 'Título A → Z', curto: 'A → Z', valor: (i) => texto(i.titulo) || null },
  { id: 'titulo-desc', icone: 'az', rotulo: 'Título Z → A', curto: 'Z → A', valor: (i) => texto(i.titulo) || null, desc: true },
  // "tenho uma hora e meia": o filme inteiro, ou um episódio da série (a duração vem do TMDB ao escolher)
  { id: 'duracao-asc', icone: 'relogio', rotulo: 'Duração: mais curtos primeiro', curto: 'Mais curtos', valor: (i) => numero(i.duracao) || null },
  { id: 'nota-imdb', icone: 'estrela', rotulo: 'Nota do IMDb', curto: 'IMDb', valor: (i) => numero(i.nota), desc: true, recurso: RECURSO_NOTAS },
  { id: 'nota-rt', icone: 'estrela', rotulo: 'Rotten Tomatoes', curto: 'Rotten Tomatoes', valor: (i) => numero(i.rt), desc: true, recurso: RECURSO_NOTAS },
  { id: 'nota-metacritic', icone: 'estrela', rotulo: 'Metacritic', curto: 'Metacritic', valor: (i) => numero(i.metacritic), desc: true, recurso: RECURSO_NOTAS },
]
/* a última atividade com o título (ms): assistiu, marcou ou guardou no Quero ver */
const atividade = (i) => Math.max(numero(i.ultimaAssistidaEm) || 0, numero(i.quando) || 0, numero(i.atualizadoEm) || 0, numero(i.adicionado) || 0) || null

export const ORDENS_BIBLIOTECA = [
  { id: 'recentes', icone: 'relogio', rotulo: 'Atividade: mais recentes', curto: 'Mais recentes', valor: atividade, desc: true },
  { id: 'antigos', icone: 'relogio', rotulo: 'Atividade: mais antigas', curto: 'Mais antigas', valor: atividade },
  { id: 'sua-nota', icone: 'estrela', rotulo: 'Sua nota', curto: 'Sua nota', valor: (i) => numero(i.notaUsuario) || null, desc: true },
  { id: 'ano-desc', icone: 'calendario', rotulo: 'Ano: mais recentes primeiro', curto: 'Ano ↓', valor: (i) => numero(i.ano), desc: true },
  { id: 'ano-asc', icone: 'calendario', rotulo: 'Ano: mais antigos primeiro', curto: 'Ano ↑', valor: (i) => numero(i.ano) },
  { id: 'titulo-asc', icone: 'az', rotulo: 'Título A → Z', curto: 'A → Z', valor: (i) => texto(i.titulo) || null },
  { id: 'titulo-desc', icone: 'az', rotulo: 'Título Z → A', curto: 'Z → A', valor: (i) => texto(i.titulo) || null, desc: true },
]

/* as páginas especiais (components/especial/FiltrosEspecial.vue): a ordem do admin, o ano e o nome */
export const ORDENS_ESPECIAL = [
  { id: 'manual', icone: 'lista', rotulo: 'Ordem do especial', curto: 'Do especial' },
  ...ORDENS_LISTA.filter((o) => ['ano-asc', 'ano-desc', 'titulo-asc', 'titulo-desc'].includes(o.id)),
]

const indices = new Map()
const indiceDe = (ordens) => {
  if (!indices.has(ordens)) indices.set(ordens, new Map(ordens.map((o) => [o.id, o])))
  return indices.get(ordens)
}

export const ordemValida = (id, ordens = ORDENS_LISTA) => (indiceDe(ordens).has(id) ? id : ordens[0].id)
export const infoDaOrdem = (id, ordens = ORDENS_LISTA) => indiceDe(ordens).get(ordemValida(id, ordens))

/* a ordem que vale: a escolhida, se o plano deixa (`pode(recurso)`); senão a padrão do catálogo */
export function ordemAplicada(escolhida, pode = () => true, ordens = ORDENS_LISTA) {
  const o = infoDaOrdem(escolhida, ordens)
  return !o.recurso || pode(o.recurso) ? o.id : ordens[0].id
}

const comparaTexto = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

/* → nova lista ordenada (a original não muda). Sem o valor = no fim; empate = a ordem manual. */
export function ordenarItens(itens = [], ordem = ORDEM_PADRAO, ordens = ORDENS_LISTA) {
  const o = infoDaOrdem(ordem, ordens)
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

/* config.aparencia com a ordem desta lista trocada (a padrão do catálogo sai do mapa) */
export function comOrdemDaLista(aparencia = {}, listaId, ordem, ordens = ORDENS_LISTA) {
  const { [listaId]: _antiga, ...outras } = aparencia?.ordemListas || {}
  const id = ordemValida(ordem, ordens)
  return { ...aparencia, ordemListas: id === ordens[0].id ? outras : { ...outras, [listaId]: id } }
}
