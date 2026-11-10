<script setup>
/*
 * O uso do Firestore hoje, neste navegador: leituras e gravações contra a franquia grátis do dia
 * (services/contadorFirestore.js conta tudo sozinho). Nas ferramentas automáticas do admin
 * (importação em lote, completar dubladores, nomes e fotos dos personagens, versões…), para ver
 * quanto a busca está custando. Só deste navegador: o uso das pessoas e as rotinas do servidor
 * contam na mesma franquia, mas não aparecem aqui.
 */
import { computed } from 'vue'
import { usoDoDia } from '@/services/contadorFirestore'
import { FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, proximaRenovacao } from '@/utils/franquiaDiaria'
import { numero } from '@/utils/numeros'

const mil = (n) => `${numero(Math.round(n / 100) / 10)} mil`
const renova = computed(() => new Date(proximaRenovacao()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
// passou de 80% de uma das duas: em destaque
const perto = computed(() => usoDoDia.value.leituras >= FRANQUIA_LEITURAS * 0.8 || usoDoDia.value.gravacoes >= FRANQUIA_GRAVACOES * 0.8)
</script>

<template>
  <p class="memoria uso-do-dia" :class="{ perto }" title="Contado neste navegador; o uso das pessoas e as rotinas do servidor gastam da mesma franquia">
    Hoje neste navegador: <strong>{{ numero(usoDoDia.leituras) }}</strong> leituras de {{ mil(FRANQUIA_LEITURAS) }}
    · <strong>{{ numero(usoDoDia.gravacoes) }}</strong> gravações de {{ mil(FRANQUIA_GRAVACOES) }}
    (a franquia grátis renova às {{ renova }}).
  </p>
</template>

<style scoped>
.uso-do-dia strong { color: var(--cream); }
.uso-do-dia.perto, .uso-do-dia.perto strong { color: var(--erro); }
</style>
