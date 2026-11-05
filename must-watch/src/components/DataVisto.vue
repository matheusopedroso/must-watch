<script setup>
/*
 * "Visto em 12 mar. 2025" — discreto, embaixo das ações do episódio. Um toque abre o calendário
 * do app (CampoData, no modo discreto) para corrigir o dia; não deixa escolher depois de hoje.
 * Só desenha e avisa a nova data (`mudar`, em ms); quem grava é a tela. Regras: utils/dataVisto.js.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import CampoData from '@/components/campos/CampoData.vue'
import { diaDoVisto, quandoDoDia, rotuloDoVisto } from '@/utils/dataVisto'
import { chaveDoDia } from '@/utils/datas'

const props = defineProps({
  quando: { type: [Number, String, Boolean], default: null }, // o instante gravado
})
const emit = defineEmits(['mudar'])

const rotulo = computed(() => rotuloDoVisto(props.quando))
const dia = computed(() => diaDoVisto(props.quando))

function escolher(iso) {
  const quando = quandoDoDia(iso)
  if (quando && iso !== dia.value) emit('mudar', quando)
}
</script>

<template>
  <CampoData
    v-if="rotulo"
    discreto
    rotulo="Dia em que você viu"
    :model-value="dia"
    :max="chaveDoDia()"
    :title="`${rotulo} · tocar para mudar o dia`"
    @update:model-value="escolher"
  >
    <template #gatilho>
      <span class="d-inline-flex align-center gap-sx">{{ rotulo }}<IconeApp nome="editar" class="data-visto-icone" /></span>
    </template>
  </CampoData>
</template>

<style scoped>
.data-visto-icone { width: 12px; height: 12px; }
</style>
