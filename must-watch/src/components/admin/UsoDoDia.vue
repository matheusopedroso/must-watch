<script setup>
/*
 * O uso do Firestore hoje NO PROJETO (todas as fontes: as pessoas, as funções, os gatilhos e este
 * navegador), contra a franquia grátis do dia — services/usoReal.js: o Cloud Monitoring (relido de 5 em
 * 5 min) + o que este navegador fez depois. No topo de toda tela do admin (AdminLayout.vue). As
 * ferramentas automáticas pausam perto do limite (utils/franquiaDiaria.js → motivoDaPausa).
 * Até a primeira consulta (ou se ela falhar), mostra a estimativa do navegador, marcada com "~".
 */
import { computed } from 'vue'
import { usarUsoReal } from '@/services/usoReal'
import { FRANQUIA_EXCLUSOES, FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, motivoDaPausa, proximaRenovacao } from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'
import { numero, numeroRedondo } from '@/utils/numeros'

defineProps({ compacto: { type: Boolean, default: false } })

const { uso } = usarUsoReal()
const renova = computed(() => hora(proximaRenovacao()))
const pausando = computed(() => Boolean(motivoDaPausa(uso.value)))
const aprox = computed(() => (uso.value.real ? '' : '~'))
const dica = computed(() => [
  `Hoje no projeto: ${numero(uso.value.leituras)} leituras de ${numero(FRANQUIA_LEITURAS)}, ${numero(uso.value.gravacoes)} gravações de ${numero(FRANQUIA_GRAVACOES)} e ${numero(uso.value.exclusoes)} exclusões de ${numero(FRANQUIA_EXCLUSOES)} grátis.`,
  uso.value.real ? `Do Cloud Monitoring às ${hora(uso.value.lidoEm)} (alguns minutos de atraso), mais o que este navegador fez depois.` : 'Estimativa deste navegador (o Monitoring ainda não respondeu).',
  `A franquia renova às ${renova.value}.`,
  pausando.value ? 'Perto do limite: as ferramentas automáticas estão pausando.' : '',
].filter(Boolean).join(' '))
</script>

<template>
  <p class="uso-do-dia d-flex align-center gap-sx m-0" :class="{ pausando, compacto }" :title="dica">
    <span><strong>{{ aprox }}{{ numeroRedondo(uso.leituras) }}</strong> leituras</span>
    <span aria-hidden="true">·</span>
    <span><strong>{{ aprox }}{{ numeroRedondo(uso.gravacoes) }}</strong> gravações</span>
    <span aria-hidden="true">·</span>
    <span><strong>{{ aprox }}{{ numeroRedondo(uso.exclusoes) }}</strong> exclusões</span>
    <span class="onde">{{ compacto ? 'hoje no projeto' : `hoje no projeto (renova às ${renova})` }}</span>
  </p>
</template>

<style scoped>
.uso-do-dia { color: var(--muted); font-size: 0.75rem; white-space: nowrap; }
.uso-do-dia strong { color: var(--cream); }
.uso-do-dia.pausando, .uso-do-dia.pausando strong { color: var(--erro); }
/* celular: o topo do admin não cabe o "hoje no projeto" (a dica ao tocar explica) */
@media (max-width: 560px) { .uso-do-dia.compacto { font-size: 0.6875rem; } .uso-do-dia.compacto .onde { display: none; } }
</style>
