/*
 * Carrega o estúdio da EstudioView: dados, títulos e dubladores vêm do mesmo índice
 * (estudios.carregarObras, 1 leitura). As regras ficam em utils/estudio.js.
 *
 *   const { id, estudo, obras, dubladores, erro, carregando, tituloPorChave, tirarTitulos } = useEstudio()
 *
 * Resposta que chega depois de trocar de estúdio é descartada (compara com o id atual).
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEstudiosStore } from '@/stores/estudios'
import { limparNomeEstudio } from '@/services/firebase/estudios'
import { semTitulos } from '@/utils/estudio'

export function useEstudio() {
  const route = useRoute()
  const router = useRouter()
  const estudiosStore = useEstudiosStore()

  const id = computed(() => String(route.params.id || ''))
  const estudo = ref(null)
  const obras = ref([])
  const dubladores = ref([])
  const erro = ref(false)
  const carregando = ref(true)

  // título → obra (os dubladores guardam só as chaves)
  const tituloPorChave = computed(() => new Map(obras.value.map((o) => [o.chave, o])))

  /* tira da tela os títulos que saíram do estúdio (o resumo do servidor chega depois) */
  function tirarTitulos(chaves) {
    const resto = semTitulos({ obras: obras.value, dubladores: dubladores.value }, chaves)
    obras.value = resto.obras
    dubladores.value = resto.dubladores
  }

  async function carregar(valor) {
    carregando.value = true
    erro.value = false
    estudo.value = null
    obras.value = []
    dubladores.value = []
    if (!valor) {
      router.replace('/busca')
      return
    }
    try {
      const resultado = await estudiosStore.carregarObras(valor)
      if (id.value !== valor) return
      const nome = resultado?.nome || limparNomeEstudio(valor.replace(/-/g, ' ')) || 'Estúdio'
      estudo.value = { ...(resultado?.estudo || { id: valor }), nome, desativado: resultado?.desativado === true }
      obras.value = resultado?.obras || []
      dubladores.value = resultado?.dubladores || []
      document.title = `${nome} — Must Watch`
    } catch (e) {
      console.warn('[Must Watch] Não foi possível carregar o estúdio:', e)
      erro.value = true
    } finally {
      if (id.value === valor) carregando.value = false
    }
  }

  watch(id, carregar, { immediate: true })

  return { id, estudo, obras, dubladores, erro, carregando, tituloPorChave, tirarTitulos }
}
