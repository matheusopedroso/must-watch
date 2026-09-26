<script setup>
import { RouterLink } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useListasStore } from '@/stores/listas'
import { plural } from '@/utils/midia'

const listas = useListasStore()
</script>

<template>
  <CabecalhoTela titulo="Listas" :subtitulo="plural(listas.listas.length + 1, 'lista', 'listas')" />
  <nav class="links-provisorios">
    <RouterLink to="/listas/quero-ver">
      Quero ver · {{ plural(listas.queroVer.length, 'título', 'títulos') }}
    </RouterLink>
    <RouterLink v-for="l in listas.listas" :key="l.id" :to="`/listas/${l.id}`">
      {{ l.nome }} · {{ plural(l.itens.length, 'título', 'títulos') }}
    </RouterLink>
  </nav>
  <div class="estado">
    <h2>Em construção</h2>
    <p>As capas, o botão Nova lista e o modal serão migrados para cá.</p>
  </div>
</template>

<style scoped>
.links-provisorios {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 620px;
  margin: 0 auto;
  padding: 0 16px;
}
.links-provisorios a {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
  color: var(--cream);
  text-decoration: none;
}
</style>
