/*
 * A lista de avaliações da página do título e do episódio (components/titulo/SecaoAvaliacoes.vue
 * e components/avaliacoes/ItemAvaliacao.vue). Só regra, sem rede. Testes em
 * tests/lista-avaliacoes.test.mjs.
 */

export const MODOS_AVALIACOES = [
  { id: 'relevantes', rotulo: 'Relevantes' },
  { id: 'recentes', rotulo: 'Recentes' },
]
// quantas aparecem de início, e quantas a mais a cada "Ver mais"
export const AVALIACOES_POR_VEZ = 5
export const AVALIACOES_A_MAIS = 10
// texto acima disso aparece cortado, com "Ver mais"
export const LIMITE_TEXTO_AVALIACAO = 320

const quando = (a) => Number(a?.atualizadoEm) || 0
const temTexto = (a) => Boolean(String(a?.descricao || '').trim())

/*
 * relevantes: a sua primeiro, depois as com comentário aberto, as com comentário de spoiler e
 *             as só com a nota (cada grupo, da mais nova para a mais antiga)
 * recentes:   da mais nova para a mais antiga, sem exceção
 */
export function ordenarAvaliacoes(lista = [], modo = 'relevantes') {
  const recentes = [...lista].sort((a, b) => quando(b) - quando(a))
  if (modo === 'recentes') return recentes
  const peso = (a) => (a.isMine ? 4 : 0) + (temTexto(a) ? (a.spoiler ? 1 : 2) : 0)
  return recentes.sort((a, b) => peso(b) - peso(a)) // o sort é estável: dentro do grupo, a data manda
}

/* a nota de 0 a 10 em 5 estrelas: 7 → cheia, cheia, cheia, meia, vazia */
export function estrelasDaNota(nota) {
  const n = Math.max(0, Math.min(10, Number(nota) || 0)) / 2
  return [0, 1, 2, 3, 4].map((i) => (n - i >= 1 ? 'cheia' : n - i >= 0.5 ? 'meia' : 'vazia'))
}

/* "hoje", "ontem", "há 3 dias" na primeira semana; depois "12 de out." ("… de 2025" em outro ano) */
export function dataDaAvaliacao(valor, agora = Date.now()) {
  const n = Number(valor)
  if (!Number.isFinite(n) || !n) return ''
  const dia = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
  const dias = Math.round((dia(agora) - dia(n)) / 86400000)
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 7) return `há ${dias} dias`
  const data = new Date(n)
  const mesmoAno = data.getFullYear() === new Date(agora).getFullYear()
  return data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(mesmoAno ? {} : { year: 'numeric' }) })
}

export const textoLongo = (texto) => String(texto || '').length > LIMITE_TEXTO_AVALIACAO

/* "O que você achou do filme?" / "da série?" / "do episódio?" */
export function perguntaDaAvaliacao(rotulo = 'título') {
  const artigo = rotulo === 'série' ? 'da' : 'do'
  return `O que você achou ${artigo} ${rotulo}?`
}
