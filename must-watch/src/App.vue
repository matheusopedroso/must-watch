<script setup>
import { defineAsyncComponent, onMounted } from 'vue'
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

onMounted(() => {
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
