<script setup>
/*
 * "Visto em 12 mar. 2025" — discreto, embaixo das ações do episódio e do filme. Viu "antes de
 * usar o app" (filme, sem data): "Visto antes do app", e o toque deixa escolher o dia. Um toque abre o calendário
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
  antes: { type: Boolean, default: false }, // viu antes de usar o app (sem data)
  vezes: { type: Number, default: 1 }, // filme visto de novo: "Visto 3 vezes · última em…"
})
const emit = defineEmits(['mudar'])

const rotulo = computed(() => rotuloDoVisto(props.quando, Date.now(), props.vezes) || (props.antes ? 'Visto antes do app' : ''))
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
