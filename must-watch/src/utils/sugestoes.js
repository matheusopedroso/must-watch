/*
 * As Sugestões da Início (components/inicio/SugestoesDaInicio.vue), na parte que é só REGRA:
 * os atalhos de gênero, o contador do botão Filtros e os avisos. Nada aqui consulta nem grava.
 * Testes em tests/sugestoes.test.mjs.
 */

/* os gêneros de filme que aparecem como atalho (Ação, Aventura, Comédia, Drama, Terror, Romance) */
export const GENEROS_FILMES_RAPIDOS = [28, 12, 35, 18, 27, 10749]

export const generosRapidos = (catalogo) => GENEROS_FILMES_RAPIDOS
  .map((id) => (catalogo || []).find((g) => g.id === id))
  .filter(Boolean)

/* "Todos" (id null) acende sem gênero; um atalho, só quando é o ÚNICO escolhido
   (mais de um veio do modal de Filtros, e aí nenhum atalho representa a escolha) */
export const generoAtivo = (generos, id) => {
  const lista = generos || []
  return id == null ? lista.length === 0 : lista.length === 1 && lista[0] === id
}
export const generosDoAtalho = (id) => (id == null ? [] : [id])

/* o número no botão Filtros: os filtros extras + o filtro rápido, se não for o padrão */
export const contarFiltros = (extrasAtivos, filtroRapido) => Number(extrasAtivos || 0) + (filtroRapido !== 'sugestao' ? 1 : 0)

export const rotuloDoTipo = (rotulo) => (rotulo === 'TODOS' ? 'Todos' : rotulo)

/* momento: um por vez; tocar no ativo desliga */
export const momentoAlternado = (atual, id) => (atual === id ? null : id)

export const avisoJaVi = (titulo, trocou = true) => (trocou
  ? `“${titulo}” foi para Assistidos ✓`
  : `“${titulo}” foi para Assistidos ✓ (sem outro título para pôr no lugar)`)

export const avisoSemSorteios = (limite) =>
  `Você já sorteou ${limite} vezes hoje. Amanhã tem mais; até lá, dá para trocar os filtros`
