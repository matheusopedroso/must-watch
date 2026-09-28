<script setup>
import { defineAsyncComponent, onMounted, onBeforeUnmount, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { RouterView, useRoute } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import AvisoToast from '@/components/AvisoToast.vue'
import { useUiStore } from '@/stores/ui'
import { useTraktStore } from '@/stores/trakt'
import { useContaStore } from '@/stores/conta'

const route = useRoute()
const ui = useUiStore()
const trakt = useTraktStore()
const conta = useContaStore()

let ultimaRolagem = 0
let rafRolagem = 0

function ehPaginaDetalhes() {
  return route.name === 'detalhes'
}

function limparEstadoRolagem() {
  document.body.removeAttribute('data-detalhes-scroll')
}

function atualizarDirecaoRolagem() {
  rafRolagem = 0

  // O comportamento especial de scroll existe somente na página de detalhes.
  // Assim, a Home e as demais telas continuam com o layout/comportamento normal.
  if (!ehPaginaDetalhes()) {
    limparEstadoRolagem()
    return
  }

  const y = Math.max(0, window.scrollY || window.pageYOffset || 0)
  const diferenca = y - ultimaRolagem

  if (y <= 8) {
    document.body.dataset.detalhesScroll = 'top'
  } else if (diferenca > 5) {
    document.body.dataset.detalhesScroll = 'down'
  } else if (diferenca < -5) {
    document.body.dataset.detalhesScroll = 'up'
  }

  ultimaRolagem = y
}

function aoRolar() {
  if (rafRolagem) return
  rafRolagem = window.requestAnimationFrame(atualizarDirecaoRolagem)
}

watch(
  () => route.name,
  (nome) => {
    ultimaRolagem = 0
    if (nome !== 'detalhes') limparEstadoRolagem()
    else document.body.dataset.detalhesScroll = 'top'
  },
  { immediate: true },
)


onMounted(() => {
  ultimaRolagem = Math.max(0, window.scrollY || window.pageYOffset || 0)
  if (ehPaginaDetalhes()) {
    document.body.dataset.detalhesScroll = ultimaRolagem > 8 ? 'up' : 'top'
  }
  window.addEventListener('scroll', aoRolar, { passive: true })
  const iniciar = async () => {
    // Carrega também as Custom Claims do Firebase Authentication.
    // Sem isso, o estado `conta.usuario.admin` permanece vazio no primeiro
    // carregamento e os controles de moderação não aparecem.
    await conta.atualizar()
    // Sempre pergunta ao servidor (o Firestore é a fonte de verdade), mesmo que
    // o aparelho ache que está desconectado. Antes, se o cache local marcasse
    // "desconectado" uma vez, o app nunca mais conferia e a conexão sumia de vez.
    const conectado = await trakt.atualizarStatus()
    if (conectado) void trakt.sincronizar({ silencioso: true })
  }

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(iniciar, { timeout: 2500 })
  } else {
    window.setTimeout(iniciar, 1500)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', aoRolar)
  if (rafRolagem) window.cancelAnimationFrame(rafRolagem)
  limparEstadoRolagem()
})

// No celular o app fica aberto em segundo plano por dias, e o onMounted acima só
// roda uma vez. Ao voltar para o app, busca o que foi assistido em outros lugares
// (Stremio etc.). O intervalo mínimo entre sincronizações fica na store do Trakt.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible' && trakt.conectado) {
    void trakt.sincronizar({ silencioso: true })
  }
})

// Modais pesados só entram no bundle quando o usuário realmente os abre.
const ModalListas = defineAsyncComponent(() => import('@/components/ModalListas.vue'))
const MarcarVisto = defineAsyncComponent(() => import('@/components/MarcarVisto.vue'))
</script>

<template>
  <div class="beam" aria-hidden="true"></div>
  <div class="grain" aria-hidden="true"></div>

  <main class="wrap">
    <RouterView v-slot="{ Component }">
      <KeepAlive include="BuscaView">
        <component :is="Component" />
      </KeepAlive>
    </RouterView>
  </main>

  <TabBar />

  <!-- Carregados somente quando o estado correspondente existe. -->
  <ModalListas v-if="typeof route.query.salvar === 'string'" />
  <MarcarVisto v-if="ui.midiaParaMarcar" />
  <AvisoToast />
</template>
