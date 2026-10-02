<script setup>
/*
 * Moldura das telas de administração (/admin/*): título, abas e os estilos
 * compartilhados (assets/admin.css). Quem não é admin nem chega aqui: a guarda
 * do router (meta.admin) manda de volta.
 */
import { RouterLink, RouterView, useRoute } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'

const route = useRoute()

const ABAS = [
  { nome: 'admin', rotulo: 'Painel' },
  { nome: 'importacao-lote', rotulo: 'Dublagens' },
  { nome: 'completar-dubladores', rotulo: 'Dubladores' },
  { nome: 'auditoria', rotulo: 'Auditoria' },
  { nome: 'sugestoes', rotulo: 'Sugestões' },
  { nome: 'convites', rotulo: 'Convites' },
]
</script>

<template>
  <div class="admin">
    <CabecalhoTela titulo="Administração" :subtitulo="route.meta.subtitulo || ''" />

    <nav class="abas" aria-label="Seções da administração">
      <RouterLink
        v-for="a in ABAS"
        :key="a.nome"
        class="aba"
        :class="{ ativa: route.name === a.nome }"
        :to="{ name: a.nome }"
        :aria-current="route.name === a.nome ? 'page' : undefined"
      >{{ a.rotulo }}</RouterLink>
    </nav>

    <RouterView />
  </div>
</template>

<style src="@/assets/admin.css"></style>

<style scoped>
.abas {
  display: flex; gap: 6px; width: min(900px, calc(100% - 32px)); margin: 0 auto 18px;
  overflow-x: auto; scrollbar-width: none;
}
.abas::-webkit-scrollbar { display: none; }
.aba {
  flex: 0 0 auto; padding: 9px 16px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.1);
  color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; text-decoration: none; white-space: nowrap;
}
.aba:hover { color: var(--cream); border-color: rgba(244, 237, 224, 0.25); }
.aba.ativa { color: var(--cream); border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1); }
</style>
