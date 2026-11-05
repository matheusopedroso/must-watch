/*
 * A ordem "Duração: mais curtos primeiro" das listas (utils/ordenarLista.js): ao escolher, os
 * títulos que ainda não têm a duração guardada perguntam ao TMDB (services/tmdb/series.js →
 * duracaoDoTitulo, em cache; 6 por vez) e ela fica na entrada da lista, numa gravação só
 * (stores/listas.js → atualizarVariosComDetalhes). Da próxima vez, nos outros aparelhos também, já está lá.
 *
 *   const duracoes = useDuracoesDaLista(() => itens.value, () => ordem.value === 'duracao-asc')
 *   duracoes.carregando: a grade espera (senão os cartões pulariam de lugar enquanto chegam)
 */
import { ref, toValue, watch } from 'vue'
import { useListasStore } from '@/stores/listas'

const POR_VEZ = 6

export function useDuracoesDaLista(obterItens, obterAtivo) {
  const listas = useListasStore()
  const carregando = ref(false)
  let vez = 0

  watch(() => [toValue(obterAtivo), (toValue(obterItens) || []).filter((i) => !i.duracao).map((i) => i.chave).join()], async ([ativo, faltam]) => {
    const minha = ++vez
    if (!ativo || !faltam) { carregando.value = false; return }
    carregando.value = true
    const { duracaoDoTitulo } = await import('@/services/tmdb/series')
    const pendentes = (toValue(obterItens) || []).filter((i) => !i.duracao && i.id && (i.tipo === 'filme' || i.tipo === 'serie'))
    const achadas = []
    for (let k = 0; k < pendentes.length; k += POR_VEZ) {
      const lote = await Promise.all(pendentes.slice(k, k + POR_VEZ).map((i) => duracaoDoTitulo(i.tipo, i.id)
        .then((duracao) => (duracao ? { chave: i.chave, duracao } : null))
        .catch(() => null)))
      achadas.push(...lote.filter(Boolean))
      if (minha !== vez) return
    }
    if (achadas.length) listas.atualizarVariosComDetalhes(achadas)
    if (minha === vez) carregando.value = false
  }, { immediate: true })

  return { carregando }
}
