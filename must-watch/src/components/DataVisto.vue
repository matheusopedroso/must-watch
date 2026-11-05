<script setup>
/*
 * "Visto em 12 mar. 2025" — discreto, embaixo das ações do episódio. Um toque abre o calendário
 * do aparelho (o <input type="date"> nativo, via showPicker) para corrigir o dia; sem o
 * showPicker (navegador antigo), o campo aparece no lugar. Só desenha e avisa a nova data
 * (`mudar`, em ms); quem grava é a tela. As regras ficam em utils/dataVisto.js.
 */
import { computed, nextTick, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { diaDoVisto, quandoDoDia, rotuloDoVisto } from '@/utils/dataVisto'
import { chaveDoDia } from '@/utils/datas'

const props = defineProps({
  quando: { type: [Number, String, Boolean], default: null }, // o instante gravado
})
const emit = defineEmits(['mudar'])

const rotulo = computed(() => rotuloDoVisto(props.quando))
const dia = computed(() => diaDoVisto(props.quando))
const hoje = computed(() => chaveDoDia())
const campo = ref(null)
const campoVisivel = ref(false) // sem showPicker

async function abrir() {
  try {
    campo.value.showPicker()
  } catch {
    campoVisivel.value = true
    await nextTick()
    campo.value?.focus()
  }
}

function escolher(e) {
  const quando = quandoDoDia(e.target.value)
  if (quando && e.target.value !== dia.value) emit('mudar', quando)
  campoVisivel.value = false
}
</script>

<template>
  <div v-if="rotulo" class="data-visto">
    <button type="button" class="data-visto-botao d-inline-flex align-center gap-sx" :title="`${rotulo} · tocar para mudar o dia`" @click="abrir">
      {{ rotulo }}<span class="so-leitor"> — mudar o dia</span>
      <IconeApp nome="editar" class="data-visto-icone" />
    </button>
    <input
      ref="campo"
      type="date"
      class="data-visto-campo"
      :class="{ visivel: campoVisivel }"
      :value="dia"
      :max="hoje"
      :tabindex="campoVisivel ? 0 : -1"
      :aria-hidden="campoVisivel ? undefined : 'true'"
      aria-label="Dia em que você viu"
      @change="escolher"
      @blur="campoVisivel = false"
    >
  </div>
</template>

<style scoped>
.data-visto { position: relative; display: inline-block; }
.data-visto-botao {
  min-height: 32px; padding: 0; border: 0; background: none;
  color: rgba(var(--cream-rgb), 0.55); font: inherit; font-size: var(--texto-min); cursor: pointer;
}
.data-visto-botao:hover { color: var(--cream); }
.data-visto-icone { width: 12px; height: 12px; }
/* o calendário abre a partir daqui; invisível até o showPicker faltar */
.data-visto-campo { position: absolute; left: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.data-visto-campo.visivel {
  position: static; width: auto; height: 40px; margin-left: 8px; padding: 0 8px; opacity: 1; pointer-events: auto;
  border: 1px solid rgba(var(--cream-rgb), 0.2); border-radius: var(--raio-sx); background: none; color: var(--cream);
  font-size: max(16px, 1rem); color-scheme: dark;
}
</style>
