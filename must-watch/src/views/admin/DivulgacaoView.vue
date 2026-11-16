<script setup>
/*
 * Admin → Divulgação: tudo o que traz gente para o beta, numa área só (antes eram três telas).
 *   Cartões        imagens para postar e o cartão de convite com QR (GeradorCartoes)
 *   Carrossel      um post de Instagram em vários slides, com a legenda (GeradorCarrossel)
 *   Mosaico        "as vozes de …": a foto da voz e os rostos dos personagens dela (GeradorMosaico)
 *   Mosaico de personagem   o contrário: o personagem e as vozes que o dublaram (GeradorMosaicoPersonagem)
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
const GeradorMosaico = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorMosaico.vue'))
const GeradorMosaicoPersonagem = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorMosaicoPersonagem.vue'))
const GeradorVideo = defineAsyncComponent(() => import('@/components/admin/divulgacao/GeradorVideo.vue'))
const ConvitesAdmin = defineAsyncComponent(() => import('@/components/admin/divulgacao/ConvitesAdmin.vue'))
const ListaEspera = defineAsyncComponent(() => import('@/components/admin/divulgacao/ListaEspera.vue'))
const ResumoPorCanal = defineAsyncComponent(() => import('@/components/admin/divulgacao/ResumoPorCanal.vue'))
const ContatosDivulgacao = defineAsyncComponent(() => import('@/components/admin/divulgacao/ContatosDivulgacao.vue'))

const ABAS_IDS = ['cartoes', 'carrossel', 'mosaico', 'mosaico-personagem', 'videos', 'convites', 'lista', 'canais', 'contatos']
const aba = useAbaNaUrl({ validas: ABAS_IDS, padrao: 'cartoes' })

// o número de quem espera convite (contado pelo AdminLayout; a lista o mantém em dia)
const pendentes = inject('pendentesAdmin', null)
const ABAS = computed(() => [
  { id: 'cartoes', rotulo: 'Cartões' },
  { id: 'carrossel', rotulo: 'Carrossel' },
  { id: 'mosaico', rotulo: 'Mosaico de voz' },
  { id: 'mosaico-personagem', rotulo: 'Mosaico de personagem' },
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
      <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Seções da divulgação" />
    </div>

    <GeradorCartoes v-if="aba === 'cartoes'" />
    <GeradorCarrossel v-else-if="aba === 'carrossel'" />
    <GeradorMosaico v-else-if="aba === 'mosaico'" />
    <GeradorMosaicoPersonagem v-else-if="aba === 'mosaico-personagem'" />
    <GeradorVideo v-else-if="aba === 'videos'" />
    <ConvitesAdmin v-else-if="aba === 'convites'" />
    <ListaEspera v-else-if="aba === 'lista'" />
    <ContatosDivulgacao v-else-if="aba === 'contatos'" />
    <div v-else class="lote">
      <ResumoPorCanal />
    </div>
  </div>
</template>

<style scoped>
.sub-abas { max-width: 1100px; }
</style>
