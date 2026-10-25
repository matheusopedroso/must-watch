<script setup>
/*
 * Listas: cinco abas — "Suas" (Quero ver + listas criadas), "Salvas" (listas de outras pessoas
 * que você salvou), "Populares" (as listas públicas mais salvas), "Pausadas" (séries pausadas,
 * fora do Continuar Assistindo) e "Assistidos" (histórico).
 * A aba fica na URL (?aba=salvas), então voltar para a tela reabre a mesma aba, e o endereço
 * antigo /assistidos cai direto nela. "listas" continua sendo o id da aba "Suas" (links antigos).
 * O topo: o título e o resumo à esquerda, as abas à direita (no celular, as abas embaixo).
 */
import { computed } from 'vue'
import Abas from '@/components/Abas.vue'
import ConteudoListas from '@/components/ConteudoListas.vue'
import ConteudoAssistidos from '@/components/ConteudoAssistidos.vue'
import ConteudoListasSalvas from '@/components/ConteudoListasSalvas.vue'
import ConteudoListasPopulares from '@/components/ConteudoListasPopulares.vue'
import ConteudoPausadas from '@/components/ConteudoPausadas.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useListasPublicasStore } from '@/stores/listasPublicas'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { plural } from '@/utils/midia'

const listas = useListasStore()
const historico = useHistoricoStore()
const publicas = useListasPublicasStore()
const acompanhamento = useAcompanhamentoStore()
const aba = useAbaNaUrl({ validas: ['listas', 'salvas', 'populares', 'pausadas', 'assistidos'], padrao: 'listas' })

const totalListas = computed(() => listas.listas.length + 1) // + "Quero ver"
const totalPausadas = computed(() => Object.keys(acompanhamento.estado.pausadas).length)
const ABAS = computed(() => [
  { id: 'listas', rotulo: 'Suas', total: totalListas.value },
  { id: 'salvas', rotulo: 'Salvas', total: publicas.salvasCarregadas ? publicas.listaSalvas.length : null },
  { id: 'populares', rotulo: 'Populares', total: null },
  { id: 'pausadas', rotulo: 'Pausadas', total: totalPausadas.value || null },
  { id: 'assistidos', rotulo: 'Assistidos', total: historico.total },
])

const subtitulo = computed(() => {
  if (aba.value === 'listas') return plural(totalListas.value, 'lista', 'listas')
  if (aba.value === 'salvas') return 'listas de outras pessoas'
  if (aba.value === 'populares') return 'as mais salvas'
  if (aba.value === 'pausadas') return totalPausadas.value ? plural(totalPausadas.value, 'série pausada', 'séries pausadas') : 'nenhuma série pausada'
  if (!historico.total) return 'nada ainda'
  const pelaApp = historico.itens.filter((i) => i.visto === 'hoje').length
  return plural(historico.total, 'título', 'títulos') + (pelaApp ? ` · ${pelaApp} pelo app` : '')
})
</script>

<template>
  <header class="topo-listas d-grid align-end gap-default">
    <div class="d-grid gap-sx">
      <h1 class="titulo m-0">Listas</h1>
      <p class="resumo m-0">{{ subtitulo }}</p>
    </div>
    <Abas v-model="aba" :abas="ABAS" rotulo="Listas e assistidos" direita />
  </header>

  <ConteudoListas v-if="aba === 'listas'" />
  <ConteudoListasSalvas v-else-if="aba === 'salvas'" />
  <ConteudoListasPopulares v-else-if="aba === 'populares'" />
  <ConteudoPausadas v-else-if="aba === 'pausadas'" />
  <ConteudoAssistidos v-else />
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
