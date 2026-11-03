import { CORRECOES_DE_NOMES } from '@/dados/correcoesDeNomes'
import { paraComparar } from '@/utils/texto'

/*
 * Aplica as correções de src/dados/correcoesDeNomes.js.
 * A chave é comparada sem acentos, maiúsculas, aspas e pontuação.
 */
const chaveDoNome = paraComparar

// montado uma vez: chave normalizada -> nome correto
const MAPA = new Map(Object.entries(CORRECOES_DE_NOMES).map(([errado, certo]) => [chaveDoNome(errado), certo]))

export function corrigirNome(nome) {
  const limpo = String(nome || '').trim()
  return MAPA.get(chaveDoNome(limpo)) || limpo
}
