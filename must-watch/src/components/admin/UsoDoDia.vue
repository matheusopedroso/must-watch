<script setup>
/*
 * O uso do Firestore hoje, neste navegador: leituras e gravações contra a franquia grátis do dia
 * (services/contadorFirestore.js conta tudo sozinho). No topo de toda tela do admin
 * (AdminLayout.vue), para ver quanto as importações e as passadas automáticas estão custando —
 * elas pausam sozinhas perto do limite (utils/franquiaDiaria.js → motivoDaPausa).
 * Só deste navegador: o uso das pessoas e as rotinas do servidor gastam da mesma franquia.
 */
import { computed } from 'vue'
import { usoDoDia } from '@/services/contadorFirestore'
import { FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, motivoDaPausa, proximaRenovacao } from '@/utils/franquiaDiaria'
import { numero, numeroRedondo } from '@/utils/numeros'

defineProps({ compacto: { type: Boolean, default: false } })

const renova = computed(() => new Date(proximaRenovacao()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
const pausando = computed(() => Boolean(motivoDaPausa(usoDoDia.value)))
const dica = computed(() => `Hoje neste navegador: ${numero(usoDoDia.value.leituras)} leituras de ${numero(FRANQUIA_LEITURAS)} e ${numero(usoDoDia.value.gravacoes)} gravações de ${numero(FRANQUIA_GRAVACOES)} grátis. A franquia renova às ${renova.value}. O uso das pessoas e as rotinas do servidor gastam da mesma franquia e não entram aqui.${pausando.value ? ' Perto do limite: as ferramentas automáticas estão pausando.' : ''}`)
</script>

<template>
  <p class="uso-do-dia d-flex align-center gap-sx m-0" :class="{ pausando, compacto }" :title="dica">
    <span><strong>{{ numeroRedondo(usoDoDia.leituras) }}</strong> leituras</span>
    <span aria-hidden="true">·</span>
    <span><strong>{{ numeroRedondo(usoDoDia.gravacoes) }}</strong> gravações</span>
    <!-- "neste navegador" à vista: o total do projeto (pessoas e rotinas) é o da Análise, bem maior -->
    <span class="onde">{{ compacto ? 'neste navegador' : `hoje neste navegador (renova às ${renova})` }}</span>
  </p>
</template>

<style scoped>
.uso-do-dia { color: var(--muted); font-size: 0.75rem; white-space: nowrap; }
.uso-do-dia strong { color: var(--cream); }
.uso-do-dia.pausando, .uso-do-dia.pausando strong { color: var(--erro); }
/* celular: o topo do admin não cabe o "neste navegador" (a dica ao tocar explica) */
@media (max-width: 560px) { .uso-do-dia.compacto { font-size: 0.6875rem; } .uso-do-dia.compacto .onde { display: none; } }
</style>
