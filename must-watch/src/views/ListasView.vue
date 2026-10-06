<script setup>
/*
 * Listas: duas abas — "Listas" (Quero ver + listas criadas) e "Assistidos"
 * (histórico). A aba fica na URL (?aba=assistidos), então voltar para a tela
 * reabre a mesma aba, e o endereço antigo /assistidos cai direto nela.
 */
import { computed } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import ConteudoListas from '@/components/ConteudoListas.vue'
import ConteudoAssistidos from '@/components/ConteudoAssistidos.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { plural } from '@/utils/midia'

const listas = useListasStore()
const historico = useHistoricoStore()
const aba = useAbaNaUrl({ validas: ['listas', 'assistidos'], padrao: 'listas' })

const totalListas = computed(() => listas.listas.length + 1) // + "Quero ver"
const ABAS = computed(() => [
  { id: 'listas', rotulo: 'Listas', total: totalListas.value },
  { id: 'assistidos', rotulo: 'Assistidos', total: historico.total },
])

const subtitulo = computed(() => {
  if (aba.value === 'listas') return plural(totalListas.value, 'lista', 'listas')
  if (!historico.total) return 'nada ainda'
  const pelaApp = historico.itens.filter((i) => i.visto === 'hoje').length
  return plural(historico.total, 'título', 'títulos') + (pelaApp ? ` · ${pelaApp} pelo app` : '')
})
</script>

<template>
  <CabecalhoTela titulo="Listas" :subtitulo="subtitulo" />

  <nav v-indicador class="abas" role="tablist" aria-label="Listas e assistidos">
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
      {{ a.rotulo }} <span>{{ a.total }}</span>
    </button>
  </nav>

  <ConteudoListas v-if="aba === 'listas'" />
  <ConteudoAssistidos v-else />
</template>

<style scoped>
.abas {
  display: flex; justify-content: center; gap: 8px;
  width: min(1180px, calc(100% - 32px)); margin: 0 auto 20px;
}
.aba {
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.12); background: rgba(244, 237, 224, 0.03); color: var(--muted);
  font-family: var(--ui); font-size: 12px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
}
.aba span { color: inherit; opacity: 0.7; font-weight: 700; }
.aba:hover { color: var(--cream); }
.aba.ativa { color: #231803; border-color: var(--gold); background: var(--gold); }
.aba.ativa span { opacity: 0.75; }
</style>
