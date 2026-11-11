<script setup>
/*
 * "Dublado na Delart · direção Manolo Rey · 11 vozes ›" no topo da página do título (DetalhesView,
 * abaixo dos dados): a dublagem à vista sem rolar. O estúdio leva à página dele; o resto abre o
 * elenco dublado. Regra do texto: utils/linhaDublagem.js. Sem dublagem cadastrada, nada aparece.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { rotaEstudio } from '@/utils/rotasPessoa'
import { slugEstudio } from '@/utils/nomeEstudio'
import { plural } from '@/utils/midia'

const props = defineProps({
  linha: { type: Object, default: null }, // linhaDaDublagem(…)
})
const emit = defineEmits(['ver-vozes'])

const estudios = computed(() => (props.linha?.estudios || []).slice(0, 2))
const maisEstudios = computed(() => Math.max(0, (props.linha?.estudios?.length || 0) - 2))
</script>

<template>
  <p v-if="linha" class="linha-dublagem d-flex flex-wrap align-center gap-sx m-0">
    <span class="linha-dublagem-icone" aria-hidden="true"><IconeApp nome="microfone" /></span>
    <template v-if="estudios.length">
      <span>{{ linha.dublagens > 1 ? `${linha.dublagens} dublagens:` : 'Dublado na' }}</span>
      <template v-for="(e, i) in estudios" :key="e">
        <span v-if="i" aria-hidden="true">e</span>
        <RouterLink class="linha-dublagem-estudio" :to="rotaEstudio(slugEstudio(e))">{{ e }}</RouterLink>
      </template>
      <span v-if="maisEstudios">+{{ maisEstudios }}</span>
    </template>
    <button type="button" class="linha-dublagem-vozes d-inline-flex align-center gap-sx p-0" @click="emit('ver-vozes')">
      <span v-if="linha.direcao"><span aria-hidden="true">· </span>direção {{ linha.direcao }}</span>
      <span v-if="linha.vozes"><span aria-hidden="true">· </span>{{ plural(linha.vozes, 'voz', 'vozes') }}</span>
      <IconeApp nome="seta-direita" aria-hidden="true" />
    </button>
  </p>
</template>

<style scoped>
.linha-dublagem { margin-top: 8px; color: rgba(var(--cream-rgb), 0.84); font-family: var(--ui); font-size: 0.8125rem; font-weight: 600; }
.linha-dublagem-icone { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: rgba(var(--gold-rgb), 0.16); color: var(--gold); }
.linha-dublagem-icone :deep(svg) { width: 14px; height: 14px; }
.linha-dublagem-estudio { color: var(--cream); font-weight: 800; text-decoration: underline; text-decoration-color: rgba(var(--cream-rgb), 0.32); text-underline-offset: 3px; }
.linha-dublagem-vozes { border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.linha-dublagem-vozes :deep(svg) { width: 14px; height: 14px; color: var(--muted); }
.linha-dublagem-vozes:hover { color: var(--cream); }
/* no celular o topo do título é centralizado: a linha também */
@media (max-width: 560px) { .linha-dublagem { justify-content: center; } }
</style>
