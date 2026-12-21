<script setup>
/*
 * O progresso da conferência (Para conferir): quanto da base já foi revisado por alguém e quanto
 * andou nos últimos 7 dias. Os números vêm de utils/progressoConferencia.js (resumoDaConferencia).
 */
import { numero, plural } from '@/utils/numeros'

defineProps({ resumo: { type: Object, required: true } })
</script>

<template>
  <div class="d-grid gap-sx m-t-default" aria-label="Progresso da conferência">
    <p class="topo d-flex flex-wrap align-center justify-between gap-sx">
      <strong>{{ resumo.porcentagem }}% da base revisada</strong>
      <span class="txt-color-muted">{{ plural(resumo.semana, 'conferida', 'conferidas') }} nos últimos 7 dias</span>
    </p>
    <div class="barra-progresso" role="progressbar" aria-label="Base revisada" :aria-valuenow="resumo.porcentagem" aria-valuemin="0" aria-valuemax="100">
      <span :style="{ width: `${resumo.porcentagem}%` }"></span>
    </div>
    <small class="txt-color-muted">
      {{ numero(resumo.conferidas) }} conferidas · {{ numero(resumo.aMao) }} cadastradas à mão · {{ numero(resumo.automaticas) }} ainda automáticas
      (de {{ plural(resumo.total, 'obra com voz', 'obras com voz') }})
    </small>
  </div>
</template>

<style scoped>
.topo { margin: 0; font-size: 0.8125rem; }
small { font-size: 0.75rem; }
</style>
