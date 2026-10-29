/*
 * Completa com a CENA os itens que só têm pôster.
 *
 * Duas faixas guardam os títulos sem backdrop, por motivos diferentes:
 *   - "Com a voz de…" vem de indices/dublagemDestaques, que só grava pôster para o documento
 *     não engordar (functions/destaques.js);
 *   - as listas da pessoa guardam o formato compacto de utils/midia.js → entradaDe, que
 *     também nasceu só com pôster. O campo `fundo` entrou depois: as entradas NOVAS já vêm
 *     com cena, as antigas não, e ninguém vai reconstruir lista de ninguém.
 *
 * Nos dois casos o backdrop não existe em lugar nenhum do Firestore, então ele vem do TMDB —
 * uma consulta leve por título, guardada no cache do aparelho. E SÓ para quem escolheu "cena"
 * em Perfil → Aparência: quem está no pôster, que é o padrão, não dispara nada disto.
 *
 *   const comCena = useCenasDaLista(() => lista.value?.itens)
 *   const { formato, itens } = useFaixaMidias(() => comCena.value, …)
 *   useCenasDaLista(() => visiveis.value, { formato: () => formatoDaTela })  ← a tela escolheu o formato
 */
import { computed, ref, watch } from 'vue'
import { cenasDosTitulos } from '@/services/tmdb/relacionados'
import { temChave } from '@/services/tmdb/cliente'
import { useConfigStore } from '@/stores/config'

export function useCenasDaLista(obterItens, { formato = null } = {}) {
  const config = useConfigStore()
  const cenas = ref({})

  const itens = computed(() => obterItens() || [])
  /* o que ainda falta: quem já tem `fundo` guardado não vira consulta */
  const semCena = computed(() => itens.value.filter((m) => m?.chave && m.tipo && m.id && !m.fundo && !(m.chave in cenas.value)))

  watch(
    [() => (formato ? formato() : config.aparencia?.cartao), () => semCena.value.map((m) => m.chave).join()],
    async ([cartao]) => {
      if (cartao !== 'cena' || !semCena.value.length || !temChave()) return
      const achadas = await cenasDosTitulos(semCena.value).catch(() => ({}))
      cenas.value = { ...cenas.value, ...achadas }
    },
    { immediate: true },
  )

  return computed(() => itens.value.map((m) => (m?.fundo ? m : { ...m, fundo: cenas.value[m?.chave] || null })))
}
