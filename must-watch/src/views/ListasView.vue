<script setup>
/*
 * Listas: cinco abas — "Suas" (Quero ver + listas criadas), "Salvas" (listas de outras pessoas
 * que você salvou), "Populares" (as listas públicas mais salvas), "Pausadas" (séries pausadas,
 * fora do Continuar Assistindo) e "Assistidos" (histórico).
 * A aba fica na URL (?aba=salvas), então voltar para a tela reabre a mesma aba, e o endereço
 * antigo /assistidos cai direto nela. "listas" continua sendo o id da aba "Suas" (links antigos).
 */
import { computed, nextTick, ref, watch } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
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

// celular: 5 abas rolam de lado; abrir já numa aba do fim (?aba=pausadas) a deixa à vista
const navAbas = ref(null)
watch(aba, async () => {
  await nextTick()
  const nav = navAbas.value
  const ativa = nav?.querySelector('.ativa')
  if (!nav || !ativa) return
  const fora = ativa.offsetLeft < nav.scrollLeft || ativa.offsetLeft + ativa.offsetWidth > nav.scrollLeft + nav.clientWidth
  if (fora) nav.scrollLeft = ativa.offsetLeft - (nav.clientWidth - ativa.offsetWidth) / 2
}, { immediate: true })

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
  <CabecalhoTela titulo="Listas" :subtitulo="subtitulo" />

  <nav ref="navAbas" v-indicador class="abas" role="tablist" aria-label="Listas e assistidos">
    <button
      v-for="a in ABAS"
      :key="a.id"
      class="aba"
      :class="{ ativa: aba === a.id }"
      type="button"
      role="tab"
      :aria-selected="aba === a.id"
      @click="aba = a.id"
    >
      {{ a.rotulo }} <span v-if="a.total !== null">{{ a.total }}</span>
    </button>
  </nav>

  <ConteudoListas v-if="aba === 'listas'" />
  <ConteudoListasSalvas v-else-if="aba === 'salvas'" />
  <ConteudoListasPopulares v-else-if="aba === 'populares'" />
  <ConteudoPausadas v-else-if="aba === 'pausadas'" />
  <ConteudoAssistidos v-else />
</template>

<style scoped>
.abas {
  display: flex; justify-content: center; gap: 8px;
  width: min(1180px, calc(100% - 32px)); margin: 0 auto 24px;
  overflow-x: auto; scrollbar-width: none; /* 5 abas: no celular estreito, rola em vez de quebrar */
}
.aba {
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.12); background: rgba(244, 237, 224, 0.03); color: var(--muted);
  font-family: var(--ui); font-size: 12px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
}
.aba span { color: inherit; opacity: 0.7; font-weight: 700; }
.aba { flex: 0 0 auto; }
.abas::-webkit-scrollbar { display: none; }
/* celular: as 5 abas começam na esquerda (centralizadas, a primeira ficaria cortada ao rolar) */
@media (max-width: 560px) {
  .abas { justify-content: flex-start; }
  .aba { padding: 8px 16px; letter-spacing: 0.06em; }
}
.aba:hover { color: var(--cream); }
.aba.ativa { color: #231803; border-color: var(--gold); background: var(--gold); }
.aba.ativa span { opacity: 0.75; }
</style>
