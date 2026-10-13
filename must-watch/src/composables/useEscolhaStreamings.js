/*
 * A escolha dos streamings que a pessoa assina: a lista de serviços do TMDB (filmes + séries,
 * os mais comuns no Brasil primeiro), a busca e a seleção, até gravar em config.filtros.
 * Usada no modal "Meus streamings" (components/ModalStreamings.vue) e no passo das boas-vindas
 * (components/boas-vindas/PassoStreamings.vue); a grade é a components/GradeStreamings.vue.
 *
 *   const escolha = useEscolhaStreamings()
 *   escolha.iniciar()          // pega a seleção salva e baixa a lista (uma vez)
 *   escolha.salvar()           // grava; → os ids marcados
 */
import { computed, ref } from 'vue'
import { listaProvedores } from '@/services/tmdb/listas'
import { analisarProvedor } from '@/utils/provedores'
import { useConfigStore } from '@/stores/config'

/* O TMDB ordena de um jeito que nem sempre bate com o que é popular aqui:
   os mais comuns no Brasil vêm primeiro, o resto segue a ordem do TMDB. */
const PRIORITARIOS = [
  'netflix', 'amazon prime video', 'disney plus', 'max', 'hbo max', 'globoplay', 'apple tv+',
  'apple tv', 'paramount plus', 'paramount+', 'mubi', 'claro video', 'looke', 'crunchyroll',
  'telecine play', 'pluto tv',
]
const ordem = (nome) => {
  const i = PRIORITARIOS.indexOf(String(nome).toLowerCase())
  return i === -1 ? 999 : i
}
const LIMITE = 30 // a lista completa do TMDB tem dezenas de serviços pouco usados

export function useEscolhaStreamings() {
  const config = useConfigStore()
  const provedores = ref([])
  const carregando = ref(false)
  const selecionados = ref(new Set())
  const busca = ref('')

  async function carregar() {
    if (provedores.value.length || carregando.value) return
    carregando.value = true
    try {
      // filmes e séries têm listas um pouco diferentes: junta as duas
      const [filmes, series] = await Promise.all([listaProvedores('filme'), listaProvedores('serie')])
      const porId = new Map()
      for (const p of [...filmes, ...series]) {
        const atual = porId.get(p.id)
        if (!atual || p.prioridade < atual.prioridade) porId.set(p.id, p)
      }
      provedores.value = [...porId.values()]
        .filter((p) => p.logo)
        .sort((a, b) => ordem(a.nome) - ordem(b.nome) || a.prioridade - b.prioridade)
        .map((p) => ({ ...p, ...analisarProvedor(p.nome) }))
    } catch (e) {
      console.warn('[Must Watch] Não foi possível carregar os streamings:', e)
    } finally {
      carregando.value = false
    }
  }

  function iniciar() {
    selecionados.value = new Set(config.filtros.streamingSelecionados || [])
    busca.value = ''
    carregar()
  }

  /* sem busca: os principais + os já marcados (mesmo que fora do top); com busca: todos que batem */
  const visiveis = computed(() => {
    const termo = busca.value.trim().toLowerCase()
    if (termo) return provedores.value.filter((p) => p.nome.toLowerCase().includes(termo))
    const topo = provedores.value.slice(0, LIMITE)
    const extras = provedores.value.slice(LIMITE).filter((p) => selecionados.value.has(p.id))
    return [...topo, ...extras]
  })

  function alternar(id) {
    const novo = new Set(selecionados.value)
    if (novo.has(id)) novo.delete(id)
    else novo.add(id)
    selecionados.value = novo
  }
  const limpar = () => { selecionados.value = new Set() }

  const mudou = computed(() => {
    const atual = config.filtros.streamingSelecionados || []
    return atual.length !== selecionados.value.size || atual.some((id) => !selecionados.value.has(id))
  })

  function salvar() {
    const ids = [...selecionados.value]
    config.filtros.streamingSelecionados = ids
    config.filtros.streamingAtivo = ids.length > 0
    return ids
  }

  return { provedores, carregando, selecionados, busca, visiveis, mudou, iniciar, alternar, limpar, salvar }
}
