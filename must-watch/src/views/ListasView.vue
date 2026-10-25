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
  <header class="topo-listas d-grid align-end gap-default">
    <div class="d-grid gap-sx">
      <h1 class="titulo m-0">Listas</h1>
      <p class="resumo m-0">{{ subtitulo }}</p>
    </div>
    <Abas v-model="aba" :abas="ABAS" rotulo="Listas" direita />
  </header>

  <ConteudoListas v-if="aba === 'listas'" />
  <ConteudoListasSalvas v-else-if="aba === 'salvas'" />
  <ConteudoListasPopulares v-else />
</template>

<style scoped>
/* título à esquerda e abas à direita, na largura do conteúdo (o visual das abas vem de Abas.vue) */
.topo-listas {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 24px;
  padding-top: 24px;
  grid-template-columns: auto minmax(0, 1fr);
}
.titulo { font-family: var(--display); font-size: clamp(32px, 5vw, 56px); font-weight: 600; line-height: 1.05; }
.resumo { color: var(--muted); font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; }
/* celular: as abas descem para baixo do título, começando à esquerda (rolam de lado se não couberem) */
@media (max-width: 760px) {
  .topo-listas { grid-template-columns: minmax(0, 1fr); padding-top: 16px; }
  .topo-listas :deep(.a-direita .abas-trilho) { justify-content: flex-start; }
}
</style>
