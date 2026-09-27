<script setup>
import { defineAsyncComponent, onMounted } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import AvisoToast from '@/components/AvisoToast.vue'
import { useUiStore } from '@/stores/ui'
import { useTraktStore } from '@/stores/trakt'

const route = useRoute()
const ui = useUiStore()
const trakt = useTraktStore()

onMounted(() => {
  const iniciar = async () => {
    if (!trakt.conectado) return
    const conectado = await trakt.atualizarStatus()
    if (conectado) void trakt.sincronizar({ silencioso: true })
  }

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(iniciar, { timeout: 2500 })
  } else {
    window.setTimeout(iniciar, 1500)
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
