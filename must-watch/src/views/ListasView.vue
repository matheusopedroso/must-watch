<script setup>
/*
 * Listas: três abas — "Suas" (Quero ver + listas criadas), "Salvas" (listas de outras pessoas
 * que você salvou) e "Populares" (as listas públicas mais salvas).
 * A aba fica na URL (?aba=salvas), então voltar para a tela reabre a mesma aba. "listas" continua
 * sendo o id da aba "Suas" (links antigos). Assistidos e Pausadas viraram Perfil → Filmes / Séries
 * (views/BibliotecaView.vue): os endereços antigos (?aba=assistidos, ?aba=pausadas) levam para lá.
 * O topo: o título e o resumo à esquerda, as abas à direita (no celular, as abas embaixo).
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Abas from '@/components/Abas.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import ConteudoListas from '@/components/ConteudoListas.vue'
import ConteudoListasSalvas from '@/components/ConteudoListasSalvas.vue'
import ConteudoListasPopulares from '@/components/ConteudoListasPopulares.vue'
import { useListasPublicasStore } from '@/stores/listasPublicas'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useListasStore } from '@/stores/listas'
import { plural } from '@/utils/midia'

const listas = useListasStore()
const publicas = useListasPublicasStore()

// as abas que saíram daqui: o link antigo abre a tela nova (as pausadas, já filtradas)
const route = useRoute()
const router = useRouter()
const MUDARAM = {
  assistidos: { name: 'biblioteca', params: { tipo: 'filmes' } },
  pausadas: { name: 'biblioteca', params: { tipo: 'series' }, query: { status: 'pausadas' } },
}
if (MUDARAM[route.query.aba]) router.replace(MUDARAM[route.query.aba])

const aba = useAbaNaUrl({ validas: ['listas', 'salvas', 'populares'], padrao: 'listas' })

const totalListas = computed(() => listas.listas.length + 1) // + "Quero ver"
const ABAS = computed(() => [
  { id: 'listas', rotulo: 'Suas', total: totalListas.value },
  { id: 'salvas', rotulo: 'Salvas', total: publicas.salvasCarregadas ? publicas.listaSalvas.length : null },
  { id: 'populares', rotulo: 'Populares', total: null },
])

const subtitulo = computed(() => {
  if (aba.value === 'salvas') return 'listas de outras pessoas'
  if (aba.value === 'populares') return 'as mais salvas'
  return plural(totalListas.value, 'lista', 'listas')
})
</script>

<template>
  <TopoPagina titulo="Listas" :resumo="subtitulo">
    <template #direita><Abas v-model="aba" :abas="ABAS" rotulo="Listas" direita /></template>
  </TopoPagina>

  <ConteudoListas v-if="aba === 'listas'" />
  <ConteudoListasSalvas v-else-if="aba === 'salvas'" />
  <ConteudoListasPopulares v-else />
</template>
