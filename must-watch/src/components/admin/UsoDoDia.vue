<script setup>
/*
 * O uso do Firestore hoje NO PROJETO (todas as fontes: as pessoas, as funções, os gatilhos e este
 * navegador), contra a franquia grátis do dia — services/usoReal.js: o Cloud Monitoring (relido de 5 em
 * 5 min) + o que este navegador fez depois. No topo de toda tela do admin (AdminLayout.vue). As
 * ferramentas automáticas pausam perto do limite (utils/franquiaDiaria.js → motivoDaPausa).
 * Até a primeira consulta (ou se ela falhar), mostra a estimativa do navegador, marcada com "~".
 * Depois de um "Continuar mesmo assim" perto do limite (services/portaoDeGravacao.js), mostra até quando as
 * gravações estão liberadas, com "perguntar de novo" para voltar a conferir antes dos 30 min.
 * O DubLanet fora do ar (services/estadoDublanet.js): "DubLanet fora desde HH:MM", com o link para a fila
 * do "Completar com o DubLanet" (Importar dublagens).
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { dublanetFora } from '@/services/estadoDublanet'
import { usarUsoReal } from '@/services/usoReal'
import { liberadoAte, voltarAPerguntar } from '@/services/portaoDeGravacao'
import { FRANQUIA_EXCLUSOES, FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, motivoDaPausa, proximaRenovacao } from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'
import { numero, numeroRedondo } from '@/utils/numeros'

defineProps({ compacto: { type: Boolean, default: false } })

const { uso } = usarUsoReal()
const renova = computed(() => hora(proximaRenovacao()))
const pausando = computed(() => Boolean(motivoDaPausa(uso.value)))
const aprox = computed(() => (uso.value.real ? '' : '~'))
// a liberação vence sozinha: o relógio de 30 s faz o aviso sumir na hora
const agora = ref(Date.now())
const relogio = setInterval(() => { agora.value = Date.now() }, 30_000)
onBeforeUnmount(() => clearInterval(relogio))
const liberado = computed(() => (liberadoAte.value > agora.value ? hora(liberadoAte.value) : ''))
const dica = computed(() => [
  `Hoje no projeto: ${numero(uso.value.leituras)} leituras de ${numero(FRANQUIA_LEITURAS)}, ${numero(uso.value.gravacoes)} gravações de ${numero(FRANQUIA_GRAVACOES)} e ${numero(uso.value.exclusoes)} exclusões de ${numero(FRANQUIA_EXCLUSOES)} grátis.`,
  uso.value.real ? `Do Cloud Monitoring às ${hora(uso.value.lidoEm)} (alguns minutos de atraso), mais o que este navegador fez depois.` : 'Estimativa deste navegador (o Monitoring ainda não respondeu).',
  `A franquia renova às ${renova.value}.`,
  pausando.value ? 'Perto do limite: as ferramentas automáticas estão pausando.' : '',
  liberado.value ? `Você escolheu continuar: as gravações não perguntam até ${liberado.value}.` : '',
  dublanetFora.value ? `O DubLanet não responde desde ${hora(dublanetFora.value.desde)}: as importações gravam a wiki e guardam a obra para completar depois.` : '',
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
    <template v-if="liberado">
      <span aria-hidden="true">·</span>
      <span class="liberado">Liberado até {{ liberado }}</span>
      <button type="button" class="btn-link" @click="voltarAPerguntar">perguntar de novo</button>
    </template>
    <template v-if="dublanetFora">
      <span aria-hidden="true">·</span>
      <RouterLink class="fora" :to="{ name: 'importacao-lote', query: { aba: 'dublanet' } }">DubLanet fora desde {{ hora(dublanetFora.desde) }}</RouterLink>
    </template>
  </p>
</template>

<style scoped>
.uso-do-dia { color: var(--muted); font-size: 0.75rem; white-space: nowrap; }
.uso-do-dia strong { color: var(--cream); }
.uso-do-dia.pausando, .uso-do-dia.pausando strong { color: var(--erro); }
.uso-do-dia .liberado, .uso-do-dia .fora { color: rgb(var(--alerta-atencao-rgb)); }
/* celular: o topo do admin não cabe o "hoje no projeto" (a dica ao tocar explica) */
@media (max-width: 560px) { .uso-do-dia.compacto { font-size: 0.6875rem; } .uso-do-dia.compacto .onde, .uso-do-dia.compacto .btn-link { display: none; } }
</style>
