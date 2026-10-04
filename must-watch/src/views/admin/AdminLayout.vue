<script setup>
/*
 * Moldura das telas de administração (/admin/*): título, abas e os estilos
 * compartilhados (assets/admin.css). Quem não é admin nem chega aqui: a guarda
 * do router (meta.admin) manda de volta.
 */
import { onMounted, provide, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { contarPedidosRemocaoFirebase, contarSugestoesPendentesFirebase } from '@/services/firebase'

const route = useRoute()

// pendentes nas abas de fila (1 contagem de cada ao abrir o painel;
// as próprias telas atualizam o número conforme resolvem os itens)
const pendentes = ref({ sugestoes: null, remocoes: null })
onMounted(async () => {
  const [sugestoes, remocoes] = await Promise.all([contarSugestoesPendentesFirebase(), contarPedidosRemocaoFirebase()])
  pendentes.value = { sugestoes, remocoes }
})
provide('definirSugestoesPendentes', (n) => { pendentes.value = { ...pendentes.value, sugestoes: n } })
provide('definirRemocoesPendentes', (n) => { pendentes.value = { ...pendentes.value, remocoes: n } })

const ABAS = [
  { nome: 'admin', rotulo: 'Painel' },
  { nome: 'importacao-lote', rotulo: 'Dublagens' },
  { nome: 'completar-dubladores', rotulo: 'Dubladores' },
  { nome: 'auditoria', rotulo: 'Auditoria' },
  { nome: 'fila-dublagem', rotulo: 'Fila' },
  { nome: 'sugestoes', rotulo: 'Sugestões' },
  { nome: 'remocoes', rotulo: 'Remoções' },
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
      >
        {{ a.rotulo }}
        <span v-if="pendentes[a.nome]" class="aba-contador" :aria-label="`${pendentes[a.nome]} pendentes`">{{ pendentes[a.nome] }}</span>
      </RouterLink>
    </nav>

    <RouterView />
  </div>
</template>

<style src="@/assets/admin.css"></style>
<style scoped>
.aba-contador {
  display: inline-grid; place-items: center; min-width: 18px; height: 18px; margin-left: 6px; padding: 0 5px;
  border-radius: 999px; background: var(--gold); color: #231803; font-size: 10.5px; font-weight: 800; line-height: 1;
}
</style>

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
