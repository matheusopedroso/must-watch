/*
 * Carrega o estúdio da EstudioView: dados, títulos e dubladores vêm do mesmo índice
 * (estudios.carregarObras, 1 leitura). As regras ficam em utils/estudio.js.
 *
 *   const { id, estudo, obras, dubladores, equipe, marcantes, erro, carregando, tituloPorChave, tirarTitulos, tentarDeNovo } = useEstudio()
 *
 * Resposta que chega depois de trocar de estúdio é descartada (compara com o id atual).
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEstudiosStore } from '@/stores/estudios'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { semTitulos } from '@/utils/estudio'
import { tipoDoErro } from '@/utils/erroCarregar'

export function useEstudio() {
  const route = useRoute()
  const router = useRouter()
  const estudiosStore = useEstudiosStore()

  const id = computed(() => String(route.params.id || ''))
  const estudo = ref(null)
  const obras = ref([])
  const dubladores = ref([])
  const equipe = ref({ direcao: [], traducao: [] }) // quem mais dirigiu e traduziu ali (a ficha)
  const marcantes = ref([]) // os 12 personagens da faixa (escolhidos no servidor)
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
    equipe.value = { direcao: [], traducao: [] }
    marcantes.value = []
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
      equipe.value = resultado?.equipe || { direcao: [], traducao: [] }
      marcantes.value = resultado?.marcantes || []
    } catch (e) {
      console.warn('[Must Watch] Não foi possível carregar o estúdio:', e)
      if (id.value === valor) erro.value = tipoDoErro(e)
    } finally {
      if (id.value === valor) carregando.value = false
    }
  }

  watch(id, carregar, { immediate: true })
  // o "Tentar de novo" do aviso de erro (components/ErroCarregar.vue)
  const tentarDeNovo = () => carregar(id.value)

  return { id, estudo, obras, dubladores, equipe, marcantes, erro, carregando, tituloPorChave, tirarTitulos, tentarDeNovo }
}
