/*
 * O status de cada título de uma tela (utils/statusTitulo.js) — a lista aberta, Perfil → Filmes / Séries
 * e as faixas do Perfil:
 *
 *   const { statusDe, contagem } = useStatusDosTitulos(() => itens.value)
 *
 * Tudo vem do que já está no aparelho (histórico, episódios, pausadas). A única consulta é o
 * resumo das séries com episódio marcado (para saber quantos já foram ao ar): leve, em cache, 4 por
 * vez e só para as que ainda não foram buscadas nesta sessão — o mesmo resumo que o botão de visto
 * do pôster e o Continuar Assistindo usam.
 */
import { computed, reactive, watch } from 'vue'
import { resumoSerie } from '@/services/tmdb/series'
import { useHistoricoStore } from '@/stores/historico'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { emParalelo } from '@/utils/paralelo'
import { contarPorStatus, statusDoTitulo } from '@/utils/statusTitulo'

// os resumos já buscados, compartilhados entre as telas (id da série → resumo | null)
const resumos = reactive({})
const pedidos = new Set()

export function useStatusDosTitulos(obterItens) {
  const historico = useHistoricoStore()
  const acompanhamento = useAcompanhamentoStore()
  const itens = computed(() => obterItens() || [])

  // uma passada só em cada coisa (com 800 títulos, contar episódio série a série pesava)
  const vistos = computed(() => new Map(historico.itens.map((i) => [i.chave, i])))
  const episodiosPorSerie = computed(() => {
    const mapa = new Map()
    for (const chave of Object.keys(historico.episodiosVistos || {})) {
      const serie = chave.split(':s')[0]
      mapa.set(serie, (mapa.get(serie) || 0) + 1)
    }
    return mapa
  })

  const statusPorChave = computed(() => {
    const mapa = new Map()
    for (const item of itens.value) {
      if (!item?.chave) continue
      mapa.set(item.chave, statusDoTitulo({
        item,
        visto: vistos.value.get(item.chave) || null,
        episodios: item.tipo === 'serie' ? episodiosPorSerie.value.get(item.chave) || 0 : 0,
        pausada: item.tipo === 'serie' && acompanhamento.estaPausada(item.chave),
        resumo: item.id ? resumos[item.id] : null,
      }))
    }
    return mapa
  })
  const statusDe = (item) => statusPorChave.value.get(item?.chave) || null
  const contagem = computed(() => contarPorStatus(itens.value, statusDe))

  /* busca o resumo das séries com episódio marcado que ainda não têm */
  watch(() => itens.value
    .filter((i) => i?.tipo === 'serie' && i.id && !pedidos.has(i.id) && episodiosPorSerie.value.get(i.chave))
    .map((i) => i.id), async (faltam) => {
    if (!faltam.length) return
    faltam.forEach((id) => pedidos.add(id))
    await emParalelo(faltam, 4, async (id) => {
      resumos[id] = await resumoSerie(id).catch(() => null)
    })
  }, { immediate: true })

  return { statusDe, contagem }
}
