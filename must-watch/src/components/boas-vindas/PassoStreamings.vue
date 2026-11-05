<script setup>
/*
 * Boas-vindas → "Onde você assiste?": a mesma grade do modal "Meus streamings"
 * (composables/useEscolhaStreamings.js + GradeStreamings.vue). Grava ao continuar
 * (BoasVindasView chama concluir()); pular não muda nada.
 */
import { onMounted } from 'vue'
import GradeStreamings from '@/components/GradeStreamings.vue'
import { useEscolhaStreamings } from '@/composables/useEscolhaStreamings'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const escolha = useEscolhaStreamings()
const { provedores, carregando, selecionados, busca, visiveis, mudou } = escolha
onMounted(escolha.iniciar)

function concluir() {
  if (!mudou.value) return
  const ids = escolha.salvar()
  if (ids.length) ui.avisar(`${plural(ids.length, 'streaming salvo', 'streamings salvos')} ✓`)
}
defineExpose({ concluir })
</script>

<template>
  <div>
    <p class="contagem txt-color-muted" aria-live="polite">
      {{ selecionados.size ? `${plural(selecionados.size, 'marcado', 'marcados')}` : 'Toque para marcar; dá para mudar depois em Configurações → Conteúdo.' }}
    </p>
    <GradeStreamings
      v-model:busca="busca"
      :provedores="provedores"
      :visiveis="visiveis"
      :selecionados="selecionados"
      :carregando="carregando"
      @alternar="escolha.alternar"
    />
  </div>
</template>

<style scoped>
.contagem { margin: 0 0 8px; font-size: 0.75rem; }
</style>
