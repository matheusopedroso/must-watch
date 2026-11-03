/*
 * O que as partes automáticas das seções de uma página especial acham agora (utils/especiais.js →
 * regra), todas juntas e sem os que o admin tirou: o discover do TMDB das seções, em cache — as
 * próprias seções já pedem o mesmo, então não sai consulta nova. Quem usa: o banner da página
 * (as cenas que se alternam, PaginaEspecial.vue) e a escolha da cena no Admin (EscolhaCena.vue).
 *
 *   const { automaticos, porSecao } = useAutomaticosDoEspecial(() => especial.secoes)
 *     automaticos  ref([mídias]): todas juntas
 *     porSecao     ref({ idDaSecao: [mídias] }): o progresso conta só o que cada seção mostra
 */
import { computed, ref, toValue, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { regraTemFiltro } from '@/utils/especiais'

export function useAutomaticosDoEspecial(obterSecoes, { espera = 300 } = {}) {
  const porSecao = ref({})
  const automaticos = computed(() => Object.values(porSecao.value).flat())
  const comRegra = computed(() => (toValue(obterSecoes) || []).filter((s) => s?.tipo !== 'vozes' && regraTemFiltro(s.regra)))
  const regras = computed(() => comRegra.value.map((s) => ({ id: s.id, regra: s.regra })))
  let rodada = 0
  const carregar = useDebounceFn(async () => {
    const minha = ++rodada
    if (!regras.value.length) { porSecao.value = {}; return }
    const { carregarSecaoDaRegra } = await import('@/services/especiais')
    const listas = await Promise.all(regras.value.map(({ regra }) => carregarSecaoDaRegra(regra)
      .then((l) => l.filter((m) => !(regra.excluir || []).includes(m.chave)))
      .catch(() => [])))
    if (minha === rodada) porSecao.value = Object.fromEntries(regras.value.map(({ id }, i) => [id, listas[i]]))
  }, espera)
  watch(() => JSON.stringify(regras.value), carregar, { immediate: true })
  return { automaticos, porSecao }
}
