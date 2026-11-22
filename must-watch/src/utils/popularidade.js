/*
 * A popularidade dos títulos no Brasil: a posição de cada um na lista /dados/titulos-populares.json
 * (~5 mil filmes e séries do TMDB, por popularidade, montada na publicação: scripts/titulosPopulares.mjs;
 * a mesma do "Você quis dizer…?" da Busca). Sem leitura do banco e sem consulta extra ao TMDB.
 * Onde vale "o título mais popular primeiro": os mosaicos da Divulgação e a Agenda de posts.
 * Título fora da lista (pouco popular, ou sem a lista no ambiente local) fica depois, na ordem que
 * já tinha. Testes em tests/popularidade.test.mjs.
 */
export const SEM_POSICAO = Number.POSITIVE_INFINITY

/* { titulos: [[tipo ('f'|'s'), id, …], …] } → Map("filme:603" → posição, 0 = o mais popular) */
export function rankingDosPopulares(doc) {
  const ranking = new Map()
  const lista = Array.isArray(doc?.titulos) ? doc.titulos : []
  lista.forEach(([tipo, id], posicao) => {
    const chave = `${tipo === 's' ? 'serie' : 'filme'}:${id}`
    if (!ranking.has(chave)) ranking.set(chave, posicao)
  })
  // as animações da lista (scripts/titulosPopulares.mjs): "f12" → "filme:12"
  ranking.animacoes = new Set((Array.isArray(doc?.animacoes) ? doc.animacoes : [])
    .map((c) => String(c).replace(/^f/, 'filme:').replace(/^s/, 'serie:')))
  return ranking
}

/*
 * A obra é de carne e osso? Só quando ela está na lista dos populares e não é animação; fora da
 * lista não dá para saber (→ false: o card fica com o pôster, como sempre foi).
 */
export const ehLiveAction = (ranking, chave) => Boolean(ranking?.has?.(String(chave)) && !ranking.animacoes?.has(String(chave)))

export const posicaoDe = (ranking, chave) => (ranking?.has?.(String(chave)) ? ranking.get(String(chave)) : SEM_POSICAO)

/*
 * Faixas de popularidade: 0 os 300 mais populares, 1 até o 1.500º, 2 o resto da lista, 3 fora dela.
 * Para quando a posição exata pesaria demais: a série longa sobe na popularidade do TMDB e traria
 * personagens pequenos dela na frente do protagonista de um filme quase tão popular.
 */
export const FAIXAS = [300, 1500]
export function faixaDe(posicao) {
  if (posicao === SEM_POSICAO) return FAIXAS.length + 1
  const i = FAIXAS.findIndex((limite) => posicao < limite)
  return i === -1 ? FAIXAS.length : i
}

/* a melhor posição entre várias chaves (um personagem em várias obras: vale a mais popular) */
export const melhorPosicao = (ranking, chaves = []) => Math.min(SEM_POSICAO, ...[...chaves].map((c) => posicaoDe(ranking, c)))

/*
 * A lista com os títulos mais populares primeiro; o empate (os dois fora da lista) mantém a ordem
 * de antes. chaves(item) → a chave ou as chaves do item. porFaixa: compara só a faixa (FAIXAS), e
 * dentro dela vale a ordem de antes (ex.: o rosto do personagem e o destaque, nos mosaicos).
 */
export function ordenarPorPopularidade(lista = [], ranking, chaves = (o) => o.chave, { porFaixa = false } = {}) {
  if (!ranking?.size) return [...lista]
  return lista
    .map((o, i) => {
      const c = chaves(o)
      const posicao = Array.isArray(c) || c instanceof Set ? melhorPosicao(ranking, c) : posicaoDe(ranking, c)
      return { o, i, p: porFaixa ? faixaDe(posicao) : posicao }
    })
    .sort((a, b) => (a.p === b.p ? a.i - b.i : a.p - b.p))
    .map((x) => x.o)
}
