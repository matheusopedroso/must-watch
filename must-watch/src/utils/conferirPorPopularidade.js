/*
 * "Para conferir" pela popularidade no Brasil (Admin → Auditoria): as dublagens importadas sozinhas
 * e ainda não conferidas, as mais vistas primeiro — o que mais gente abre é o que mais vale conferir.
 *   ranking: Map("filme:603" → posição, 0 = a mais popular) de utils/popularidade.js (arquivo estático,
 *            sem leitura do banco) · dubladas: Set das chaves curtas de indices/obrasDubladas
 * A consulta vai em lotes de 30 (o limite do "in" do Firestore) pela ordem da fila e para ao juntar
 * o que a lista mostra: ~50 leituras, como a ordem por data. Testes em tests/conferir-por-popularidade.test.mjs.
 */
import { chaveCurta } from '@/utils/vozes'

export const TAMANHO_DO_LOTE = 30
// teto de consultas por "Ver" (cada lote sem nenhuma para conferir ainda custa 1 leitura)
export const MAX_LOTES = 20

/* as obras dubladas que estão no ranking, da mais popular para a menos → ['filme:12', …] */
export function filaPorPopularidade(ranking, dubladas) {
  const tem = dubladas instanceof Set && dubladas.size ? (chave) => dubladas.has(chaveCurta(chave)) : () => true
  return [...(ranking instanceof Map ? ranking : new Map())]
    .filter(([chave]) => tem(chave))
    .sort((a, b) => a[1] - b[1])
    .map(([chave]) => chave)
}

export function emLotes(lista = [], tamanho = TAMANHO_DO_LOTE) {
  const lotes = []
  for (let i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho))
  return lotes
}

/* cada item ganha a posição (1 = a mais popular) e a lista sai nessa ordem */
export function comPosicao(itens = [], ranking = new Map()) {
  return itens
    .map((item) => ({ ...item, posicao: ranking.has(item.chave) ? ranking.get(item.chave) + 1 : null }))
    .sort((a, b) => (a.posicao ?? Infinity) - (b.posicao ?? Infinity))
}
