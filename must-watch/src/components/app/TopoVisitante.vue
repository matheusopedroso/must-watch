<script setup>
/*
 * O topo de quem não tem conta: o MESMO topo de quem tem (TopoApp.vue), com outro conteúdo —
 * as páginas abertas no vidro do meio e, à direita, Entrar (com o Google).
 * Aparece na vitrine (a "/" do visitante) e, no computador, nas páginas abertas por link
 * (título, temporada, pessoa, estúdio, lista pública…; App.vue). No celular essas páginas seguem
 * com o convite no pé (ConviteVisitante), porque o topo delas é do banner.
 *
 * `conviteAoRolar` (vitrine): o "Entrar" só entra depois do primeiro bloco, que já tem o
 * botão grande.
 */
import { computed } from 'vue'
import { useWindowScroll } from '@vueuse/core'
import { RouterLink, useRoute } from 'vue-router'
import TopoApp from '@/components/app/TopoApp.vue'
import { ABAS_VISITANTE } from '@/utils/vitrine'

const props = defineProps({
  conviteAoRolar: { type: Boolean, default: false },
  oculto: { type: Boolean, default: false },
})

const route = useRoute()
const { y } = useWindowScroll({ throttle: 100 })
const mostraConvite = computed(() => !props.conviteAoRolar || y.value > 520)
// fora da "/", entrar ou pedir convite volta para a página em que a pessoa estava
const volta = computed(() => (route.name === 'home' ? undefined : route.fullPath))
</script>

<template>
  <TopoApp :abas="ABAS_VISITANTE" :oculto="props.oculto" lado-no-celular compacto rotulo="Explore sem conta">
    <template #lado>
      <Transition name="aparece">
        <RouterLink v-if="mostraConvite" class="btn-principal medio" :to="{ name: 'entrar', query: { volta } }">Entrar</RouterLink>
      </Transition>
    </template>
  </TopoApp>
</template>

<style scoped>
.aparece-enter-active, .aparece-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.aparece-enter-from, .aparece-leave-to { opacity: 0; transform: translateY(-8px); }
</style>
