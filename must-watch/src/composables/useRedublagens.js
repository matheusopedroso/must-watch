/*
 * Quantas dublagens brasileiras cada título tem, quando tem mais de uma (indices/redublagens, da
 * rotina de domingo: functions/redublagens.js). Baixado uma vez por sessão, no máximo 1 leitura por
 * aparelho por dia (cópia do dia em services/firebase/indices.js), na primeira vez que um cartão pede.
 *   useSeloRedublagem(midia) → computed: 0, ou o número de dublagens (2, 3…) para o selo do pôster
 * Quem vê: todo mundo com acesso ao beta (o índice é do catálogo); sem acesso, o selo só não aparece.
 */
import { computed, shallowRef, toValue } from 'vue'
import { chaveCurta, chaveDaMidia } from '@/utils/vozes'
import { lerRedublagens } from '@/utils/redublagens'

const porObra = shallowRef(null) // Map: "f11" → 3
let pedido = null

function carregar() {
  if (!pedido) {
    pedido = import('@/services/firebase/indices')
      .then(({ carregarRedublagensFirebase }) => carregarRedublagensFirebase())
      .then((doc) => { porObra.value = new Map(lerRedublagens(doc).map((i) => [chaveCurta(i.chave), i.versoes.length])) })
      .catch(() => { pedido = null }) // sem rede ou sem acesso: tenta de novo na próxima vez
  }
  return pedido
}

export const dublagensDaObra = (mapa, midia) => mapa?.get(chaveCurta(chaveDaMidia(midia))) || 0

export function useSeloRedublagem(midia) {
  carregar()
  return computed(() => dublagensDaObra(porObra.value, toValue(midia)))
}
