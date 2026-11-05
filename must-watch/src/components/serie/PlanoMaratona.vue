<script setup>
/*
 * O plano de maratona na página da série: o que ver hoje, quanto falta e até quando. Toque em
 * "Editar" abre o ModalMaratona. Sem plano, não aparece (o "⋮ Mais" da série é que cria).
 * As contas: composables/useMaratona.js (do histórico daqui: marcou, muda na hora).
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { useMaratona } from '@/composables/useMaratona'
import { diaEm, diaTexto, duracaoTexto, rotuloEpisodios } from '@/utils/maratona'

const props = defineProps({ midia: { type: Object, required: true } })
const emit = defineEmits(['editar'])

const maratona = useMaratona(() => props.midia)
const plano = maratona.plano
const andamento = maratona.andamento
const hoje = diaEm()
const pct = computed(() => (andamento.value ? Math.round((andamento.value.vistos / andamento.value.total) * 100) : 0))
const primeiro = computed(() => andamento.value?.conta.hoje[0] || null)
</script>

<template>
  <section v-if="plano && andamento" class="plano-maratona d-grid gap-sx p-default radius-md" aria-label="Plano de maratona">
    <header class="d-flex align-center gap-sx">
      <span class="plano-icone flex-center radius-full" aria-hidden="true"><IconeApp nome="calendario" /></span>
      <div class="d-grid">
        <strong>{{ plano.rotulo }}</strong>
        <small class="txt-color-muted">até {{ diaTexto(plano.ate, hoje) }} · {{ andamento.vistos }} de {{ andamento.total }}</small>
      </div>
      <button class="pilula m-l-auto" type="button" @click="emit('editar')">Editar</button>
    </header>

    <div class="plano-barra radius-pilula" aria-hidden="true"><span :style="{ width: `${pct}%` }"></span></div>

    <p v-if="andamento.conta.fim" class="m-0">Plano cumprido! Você terminou dentro do prazo.</p>
    <p v-else-if="andamento.conta.atrasado" class="m-0">O prazo acabou e faltam {{ andamento.faltam.length }}. <button class="plano-link p-0" type="button" @click="emit('editar')">Fazer um plano novo</button></p>
    <p v-else-if="!andamento.conta.hoje.length" class="m-0">A parte de hoje está feita. Amanhã tem mais.</p>
    <p v-else class="m-0">
      Hoje: <RouterLink :to="{ name: 'episodio', params: { serieId: plano.serieId, temporada: primeiro.t, episodio: primeiro.e } }" class="txt-color-golden txt-weight-bold">{{ rotuloEpisodios(andamento.conta.hoje) }}</RouterLink>
      <span class="txt-color-muted"> · {{ duracaoTexto(andamento.conta.minutosHoje) }}</span>
    </p>
  </section>
</template>

<style scoped>
.plano-maratona { background: rgba(var(--cream-rgb), 0.04); border: 1px solid rgba(var(--gold-rgb), 0.22); }
.plano-icone { width: 40px; height: 40px; flex: 0 0 auto; color: var(--gold); background: rgba(var(--gold-rgb), 0.12); }
.plano-icone :deep(svg) { width: 20px; height: 20px; }
.plano-barra { height: 4px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.plano-barra span { display: block; height: 100%; background: var(--gold); transition: width 0.3s; }
.plano-link { background: none; border: 0; color: var(--gold); font: inherit; cursor: pointer; text-decoration: underline; }
</style>
