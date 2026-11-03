/*
 * A faixa do tema do momento na Início (components/tema/FaixaTema.vue): só regra, sem rede.
 * Quem busca é services/faixaTema.js.
 *   Halloween  filmes com a palavra-chave "halloween" do TMDB, intercalados com o terror mais votado
 *   Natal      filmes e séries com a palavra-chave "christmas", sem terror e suspense nos filmes
 *              e só família e comédia nas séries, sem anime e ação (a palavra pega muita coisa
 *              que só se passa no Natal)
 *   Oscar      os indicados da edição (o JSON da tela Indicados), Melhor filme primeiro e depois
 *              quem tem mais indicações; antes dos indicados saírem, os vencedores do ano anterior
 * Testes em tests/faixa-tema.test.mjs.
 */

/* ids do TMDB (search/keyword e genre/movie/list) */
export const PALAVRA_HALLOWEEN = 3335
export const PALAVRA_NATAL = 207317
export const GENERO_TERROR = 27
export const FILMES_FORA_DO_NATAL = '27,53' // terror, suspense
export const SERIES_DO_NATAL = '10751|35' // família, comédia
export const SERIES_FORA_DO_NATAL = '16,10759' // animação (no TMDB, quase só anime), ação e aventura
export const MAXIMO_DA_FAIXA = 24

/* uma de cada lista, alternando, sem repetir a mesma obra */
export function intercalar(a = [], b = []) {
  const vistas = new Set()
  const saida = []
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    for (const m of [a[i], b[i]]) {
      if (m?.chave && !vistas.has(m.chave)) {
        vistas.add(m.chave)
        saida.push(m)
      }
    }
  }
  return saida
}

/* os dublados primeiro, sem mudar a ordem dentro de cada grupo (sem saber quem é dublado: igual) */
export function dubladosPrimeiro(lista = [], dublado = null) {
  if (!dublado) return lista
  return [...lista.filter((m) => dublado(m)), ...lista.filter((m) => !dublado(m))]
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

/*
 * As obras da edição para a faixa: { ...obra, indicacoes, vitorias, melhorFilme, venceuMelhorFilme }.
 * Só as que têm TMDB (chave e pôster); Melhor filme primeiro (o vencedor na frente), depois por
 * vitórias e por indicações.
 */
export function obrasDoOscar(edicao) {
  if (!edicao?.categorias?.length || !edicao.obras?.length) return []
  const contas = edicao.obras.map(() => ({ indicacoes: 0, vitorias: 0, melhorFilme: false, venceuMelhorFilme: false }))
  for (const categoria of edicao.categorias) {
    for (const ind of categoria.indicados || []) {
      const conta = contas[ind.o]
      if (!conta) continue
      conta.indicacoes += 1
      if (ind.v) conta.vitorias += 1
      if (categoria.chave === 'filme') {
        conta.melhorFilme = true
        if (ind.v) conta.venceuMelhorFilme = true
      }
    }
  }
  const peso = (o) => [o.venceuMelhorFilme, o.melhorFilme, o.vitorias, o.indicacoes].map(Number)
  return edicao.obras
    .map((obra, i) => ({ ...obra, ...contas[i] }))
    .filter((o) => o.chave && o.poster && o.indicacoes)
    .sort((a, b) => {
      const pa = peso(a)
      const pb = peso(b)
      const i = pa.findIndex((v, j) => v !== pb[j])
      return i < 0 ? 0 : pb[i] - pa[i]
    })
    .slice(0, MAXIMO_DA_FAIXA)
}

export const temVencedores = (edicao) => Boolean(edicao?.categorias?.some((c) => (c.indicados || []).some((i) => i.v)))

/* "Indicados ao Oscar 2027" ou "Vencedores do Oscar 2026" */
export const tituloDoOscar = (ano, vencedores) => (vencedores ? `Vencedores do Oscar ${ano}` : `Indicados ao Oscar ${ano}`)

/* o selo (só de quem venceu) e a linha de baixo de cada cartão do Oscar */
/* (o selo é curto de propósito: no celular ele divide o canto do pôster com o Quero ver) */
export const seloDoOscar = (obra) => (obra.vitorias ? { selo: 'Venceu', seloClasse: 'novo' } : { selo: '', seloClasse: '' })
export function infoDoOscar(obra) {
  const indicacoes = plural(obra.indicacoes, 'indicação', 'indicações')
  const premios = plural(obra.vitorias, 'prêmio', 'prêmios')
  if (obra.venceuMelhorFilme) return `Melhor filme · ${premios}`
  if (obra.vitorias) return `${premios} · ${indicacoes}`
  return obra.melhorFilme ? `Melhor filme · ${indicacoes}` : indicacoes
}
