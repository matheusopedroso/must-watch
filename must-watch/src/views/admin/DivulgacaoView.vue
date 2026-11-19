<script setup>
/*
 * Admin → Divulgação: tudo o que traz gente para o beta, numa área só (antes eram três telas).
 *   Cartões        imagens para postar e o cartão de convite com QR (GeradorCartoes)
 *   Carrossel      um post de Instagram em vários slides, com a legenda (GeradorCarrossel)
 *   Mosaicos       os três mosaicos numa tela (GeradorMosaicos): o da voz, o do personagem e o da obra
 *   Agenda         um post por dia no TikTok, no padrão da semana, agendado pelo Zernio (agenda/AgendaPosts)
 *   Vídeos         vídeo vertical para TikTok/Reels, gravado no navegador, com a legenda (GeradorVideo)
 *   Convites       gerar códigos, com canal (ConvitesAdmin)
 *   Lista de espera quem pediu convite; convidar com um toque (ListaEspera)
 *   Canais         de onde vem quem entra e quem continua usando (ResumoPorCanal)
 *   Contatos       quem abordar (dubladores, canais, podcasts) e em que pé está cada conversa (ContatosDivulgacao)
 * A aba fica na URL (?aba=convites); os links "Cartão" das outras abas abrem os Cartões já com
 * o convite. Cada aba só carrega o que é dela quando é aberta.
 */
import { computed, defineAsyncComponent, inject } from 'vue'
import Abas from '@/components/Abas.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

// cada aba é baixada só quando é aberta
const GeradorCartoes = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorCartoes.vue'))
const GeradorCarrossel = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorCarrossel.vue'))
const GeradorMosaicos = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorMosaicos.vue'))
const AgendaPosts = defineAsyncComponent(() => import('@/components/admin/divulgacao/agenda/AgendaPosts.vue'))
const GeradorVideo = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorVideo.vue'))
const ConvitesAdmin = defineAsyncComponent(() => import('@/components/admin/divulgacao/ConvitesAdmin.vue'))
const ListaEspera = defineAsyncComponent(() => import('@/components/admin/divulgacao/ListaEspera.vue'))
const ResumoPorCanal = defineAsyncComponent(() => import('@/components/admin/divulgacao/ResumoPorCanal.vue'))
const ContatosDivulgacao = defineAsyncComponent(() => import('@/components/admin/divulgacao/ContatosDivulgacao.vue'))

const ABAS_IDS = ['cartoes', 'carrossel', 'mosaico', 'mosaico-personagem', 'agenda', 'videos', 'convites', 'lista', 'canais', 'contatos']
const aba = useAbaNaUrl({ validas: ABAS_IDS, padrao: 'cartoes' })
// a aba "Mosaico de personagem" virou uma escolha dentro de Mosaicos: o link antigo continua abrindo
const abaAberta = computed(() => (aba.value === 'mosaico-personagem' ? 'mosaico' : aba.value))

// o número de quem espera convite (contado pelo AdminLayout; a lista o mantém em dia)
const pendentes = inject('pendentesAdmin', null)
const ABAS = computed(() => [
  { id: 'cartoes', rotulo: 'Cartões' },
  { id: 'carrossel', rotulo: 'Carrossel' },
  { id: 'mosaico', rotulo: 'Mosaicos' },
  { id: 'agenda', rotulo: 'Agenda' },
  { id: 'videos', rotulo: 'Vídeos' },
  { id: 'convites', rotulo: 'Convites' },
  { id: 'lista', rotulo: 'Lista de espera', total: pendentes?.value?.['lista-espera'] || null },
  { id: 'canais', rotulo: 'Canais' },
  { id: 'contatos', rotulo: 'Contatos' },
])
</script>

<template>
  <div class="divulgacao">
    <div class="sub-abas m-b-default">
      <Abas :model-value="abaAberta" :abas="ABAS" variante="capsula" rotulo="Seções da divulgação" @update:model-value="aba = $event" />
    </div>

    <GeradorCartoes v-if="abaAberta === 'cartoes'" />
    <GeradorCarrossel v-else-if="abaAberta === 'carrossel'" />
    <GeradorMosaicos v-else-if="abaAberta === 'mosaico'" />
    <AgendaPosts v-else-if="abaAberta === 'agenda'" />
    <GeradorVideo v-else-if="abaAberta === 'videos'" />
    <ConvitesAdmin v-else-if="abaAberta === 'convites'" />
    <ListaEspera v-else-if="abaAberta === 'lista'" />
    <ContatosDivulgacao v-else-if="abaAberta === 'contatos'" />
    <div v-else class="lote">
      <ResumoPorCanal />
    </div>
  </div>
</template>

<style scoped>
.sub-abas { max-width: 1100px; }
</style>
