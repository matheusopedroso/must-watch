/*
 * O índice das saídas dos streamings (indices/saindoDoStreaming) uma vez por sessão para as telas
 * que mostram o "sai do catálogo": a faixa da Início (SaindoDoStreaming.vue) e o selo nos cartões
 * das suas listas (ListaDetalheView.vue). A leitura em si é de 1 por aparelho por dia
 * (services/firebase/indices.js); as regras ficam em utils/saindoDoStreaming.js.
 *   useIndiceStreaming() → { indice (shallowRef: { itens, chegadas } | null), carregar() }
 *   useSeloDeSaida()     → (midia) => { texto: 'Até sexta', info: 'Netflix' } | null
 */
import { computed, shallowRef } from 'vue'
import { carregarSaindoDoStreaming } from '@/repositorios/indices'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { seloNaLista, soNosMeusStreamings } from '@/utils/saindoDoStreaming'
import { chaveDaMidia } from '@/utils/vozes'

const indice = shallowRef(null)
let pedido = null

function carregar() {
  pedido ||= carregarSaindoDoStreaming()
    .then((dados) => { indice.value = dados || null })
    .catch(() => { pedido = null }) // sem rede: tenta de novo na próxima tela
  return pedido
}

export const useIndiceStreaming = () => ({ indice, carregar })

/* o selo do cartão: o índice só é pedido quando o 1º cartão aparece (lista vazia não lê nada) */
export function useSeloDeSaida() {
  const config = useConfigStore()
  const historico = useHistoricoStore()
  const saidas = computed(() => soNosMeusStreamings(indice.value?.itens, config.filtros.streamingSelecionados))
  return (midia) => {
    if (!pedido) carregar()
    const chave = chaveDaMidia(midia)
    if (!saidas.value || !chave || historico.jaAssistiu(chave)) return null
    return seloNaLista(saidas.value, chave)
  }
}
