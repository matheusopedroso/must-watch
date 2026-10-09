/*
 * Enquanto `ativo` (aba Avisos aberta, menu do sininho aberto): marca os avisos como vistos
 * (apaga a bolinha) e devolve quais eram novos, para continuarem destacados na tela.
 */
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAvisosStore } from '@/stores/avisos'
import { useUiStore } from '@/stores/ui'
import { destinoDoAviso } from '@/utils/avisos'

export function useDestaqueAvisos(ativo = () => true) {
  const avisos = useAvisosStore()
  avisos.iniciar()
  const destacados = ref(new Set())
  watch(
    () => [Boolean(typeof ativo === 'function' ? ativo() : ativo.value), avisos.carregado, avisos.avisos.map((a) => a.chave).join(',')],
    ([estaAtivo]) => {
      if (!estaAtivo || !avisos.carregado) return
      if (avisos.naoVistos.length) destacados.value = new Set([...destacados.value, ...avisos.naoVistos.map((a) => a.chave)])
      avisos.marcarVistos()
    },
    { immediate: true },
  )
  return destacados
}

/* abre o aviso: episódio, temporada (estreia) ou a página do título (filme) */
export function useAbrirAviso() {
  const router = useRouter()
  const ui = useUiStore()
  return (a) => {
    const destino = destinoDoAviso(a)
    if (destino) router.push(destino)
    else ui.abrirDetalhes({ chave: a.chaveTitulo, tipo: a.midiaTipo, id: a.id, titulo: a.titulo })
  }
}
