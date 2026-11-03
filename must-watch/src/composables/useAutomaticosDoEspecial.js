/*
 * O que as partes automáticas das seções de uma página especial acham agora (utils/especiais.js →
 * regra), todas juntas e sem os que o admin tirou: o discover do TMDB das seções, em cache — as
 * próprias seções já pedem o mesmo, então não sai consulta nova. Quem usa: o banner da página
 * (as cenas que se alternam, PaginaEspecial.vue) e a escolha da cena no Admin (EscolhaCena.vue).
 *
 *   const automaticos = useAutomaticosDoEspecial(() => especial.secoes)   // ref([mídias])
 */
import { computed, ref, toValue, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { regraTemFiltro } from '@/utils/especiais'

export function useAutomaticosDoEspecial(obterSecoes, { espera = 300 } = {}) {
  const automaticos = ref([])
  const regras = computed(() => (toValue(obterSecoes) || []).filter((s) => s?.tipo !== 'vozes').map((s) => s.regra).filter(regraTemFiltro))
  let rodada = 0
  const carregar = useDebounceFn(async () => {
    const minha = ++rodada
    if (!regras.value.length) { automaticos.value = []; return }
    const { carregarSecaoDaRegra } = await import('@/services/especiais')
    const listas = await Promise.all(regras.value.map((r) => carregarSecaoDaRegra(r)
      .then((l) => l.filter((m) => !(r.excluir || []).includes(m.chave)))
      .catch(() => [])))
    if (minha === rodada) automaticos.value = listas.flat()
  }, espera)
  watch(() => JSON.stringify(regras.value), carregar, { immediate: true })
  return automaticos
}
