<script setup>
/*
 * Início: "Filmes grátis nos streamings" — filmes bem avaliados que dá para ver de graça no Brasil
 * (com anúncios ou gratuitos: Pluto TV, Mercado Play, Plex…), para quem não quer mais uma assinatura.
 * Só FILMES: série "grátis" costuma ser só o 1º episódio, e o selo enganaria.
 * Lojas de aluguel (Apple TV, Google Play, Amazon Video) às vezes aparecem como "grátis" por um
 * período de teste: esses ficam de fora — só entra quem tem um serviço grátis de verdade.
 * Custo: 1 consulta ao TMDB (discover, em cache) + onde assistir de até 24 filmes (em cache).
 * Nenhuma leitura no Firestore. Já assistidos ficam de fora. Junto da faixa "Agora na Pluto TV" (ao vivo).
 */
import { onMounted, ref } from 'vue'
import FaixaTitulos from './FaixaTitulos.vue'
import { descobrir, ondeAssistir, temChave } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { analisarProvedor } from '@/utils/provedores'
import { useFaixaMidias } from '@/composables/useFaixaMidias'

const LOJAS = new Set([2, 3, 10]) // Apple TV (loja), Google Play Filmes, Amazon Video
const MAXIMO = 15

const historico = useHistoricoStore()
const ui = useUiStore()
const filmes = ref([]) // [{ ...midia, servico }] só os que têm serviço grátis de verdade

const PARAMS = {
  watch_region: 'BR',
  with_watch_monetization_types: 'free|ads',
  sort_by: 'popularity.desc',
  'vote_average.gte': 6.5,
  'vote_count.gte': 300,
}

onMounted(async () => {
  if (!temChave()) return
  try {
    const { midias } = await descobrir('filme', PARAMS)
    const candidatos = midias.filter((m) => m.poster && !historico.jaAssistiu(m.chave)).slice(0, 24)
    const provedores = await Promise.all(candidatos.map((m) => ondeAssistir(m.tipo, m.id)))
    filmes.value = candidatos
      .map((m, i) => {
        const gratis = [...(provedores[i]?.gratis || []), ...(provedores[i]?.anuncios || [])].find((p) => !LOJAS.has(p.id))
        return gratis ? { ...m, servico: analisarProvedor(gratis.nome).nome } : null
      })
      .filter(Boolean)
  } catch { filmes.value = [] }
})

const { formato, itens } = useFaixaMidias(
  () => filmes.value.filter((m) => !historico.jaAssistiu(m.chave)).slice(0, MAXIMO),
  (m) => ({ selo: 'Grátis', seloClasse: 'gratis', info: m.servico }),
)
</script>

<template>
  <FaixaTitulos
    id="gratis-streamings"
    secao-inicio="gratis"
    titulo="Filmes grátis nos streamings"
    icone="◎"
    :itens="itens"
    :formato="formato"
    rotulo="Filmes para ver de graça, com anúncios"
    @abrir="ui.abrirDetalhes"
  />
</template>
