/*
 * O modal "dubladores de um título" da EstudioView: abre na hora com o título e carrega a
 * dublagem dele (dublagens.carregar, com cache). Um cartão por dublador: utils/estudio.js.
 *
 *   const { obraAberta, dubladoresObra, carregandoDubladores, abrirObra } = useDubladoresDaObra()
 *
 * Trocar de título no meio descarta a resposta do anterior.
 */
import { ref } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { dubladoresDaObra } from '@/utils/estudio'

export function useDubladoresDaObra() {
  const dublagensStore = useDublagensStore()
  const obraAberta = ref(null)
  const dubladoresObra = ref([])
  const carregandoDubladores = ref(false)
  const aindaAberta = (chave) => obraAberta.value?.chave === chave

  async function abrirObra(obra) {
    if (!obra?.chave) return
    obraAberta.value = obra
    dubladoresObra.value = []
    carregandoDubladores.value = true
    try {
      const dados = await dublagensStore.carregar(obra.chave)
      if (aindaAberta(obra.chave)) dubladoresObra.value = dubladoresDaObra(dados)
    } catch (e) {
      console.warn('[Must Watch] Não foi possível carregar os dubladores do trabalho:', e)
      if (aindaAberta(obra.chave)) dubladoresObra.value = []
    } finally {
      if (aindaAberta(obra.chave)) carregandoDubladores.value = false
    }
  }

  // a fonte (Dublagem Wiki etc.) da dublagem aberta, para o crédito do modal
  const fonteDaObra = () => (obraAberta.value ? dublagensStore.fonteDe(obraAberta.value.chave) : null)

  return { obraAberta, dubladoresObra, carregandoDubladores, abrirObra, fonteDaObra }
}
