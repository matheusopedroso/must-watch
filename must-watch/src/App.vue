<script setup>
import { RouterView } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import ModalDetalhes from '@/components/ModalDetalhes.vue'
import ModalListas from '@/components/ModalListas.vue'
import AvisoToast from '@/components/AvisoToast.vue'
import MarcarVisto from '@/components/MarcarVisto.vue'
</script>

<template>
  <div class="beam" aria-hidden="true"></div>
  <div class="grain" aria-hidden="true"></div>

  <main class="wrap">
    <!-- KeepAlive: a Busca não perde o que foi digitado ao trocar de aba e voltar -->
    <RouterView v-slot="{ Component }">
      <KeepAlive include="BuscaView">
        <component :is="Component" />
      </KeepAlive>
    </RouterView>
  </main>

  <TabBar />

  <!-- modais e avisos globais: abrem de qualquer tela -->
  <ModalDetalhes />
  <ModalListas />
  <MarcarVisto />
  <AvisoToast />
</template>
