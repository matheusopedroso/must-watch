<script setup>
/*
 * O chip de voltar das telas que não têm a barra do título (BarraFlutuante).
 *
 * Dois comportamentos, porque "voltar" quer dizer duas coisas diferentes:
 *
 *   com `para`  → volta para a tela MÃE. Se a pessoa veio de lá, usa o voltar do navegador
 *                 (mantém a rolagem); se chegou por outro caminho — um link de notificação,
 *                 por exemplo — abre a mãe mesmo assim. É o caso de uma seção do Perfil.
 *   sem `para`  → volta para onde a pessoa estava. Se a tela foi aberta direto (link
 *                 compartilhado, sem histórico do app), cai na Início em vez de não fazer
 *                 nada — que é o bug clássico de um voltar sem para onde ir.
 */
import { useRouter } from 'vue-router'
import { voltarPara } from '@/utils/navegacao'

const props = defineProps({
  para: { type: [String, Object], default: null }, // a tela mãe
  rotulo: { type: String, default: 'Voltar' },
})

const router = useRouter()

function voltar() {
  if (props.para) return voltarPara(router, props.para)
  if (window.history.state?.back) return router.back()
  router.push('/')
}
</script>

<template>
  <button type="button" class="voltar d-inline-flex align-center gap-sx radius-md" @click="voltar">
    <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
    {{ rotulo }}
  </button>
</template>

<style scoped>
.voltar {
  /* dentro de um grid (topo das telas) o chip não estica na largura toda */
  justify-self: start;
  padding: 8px 16px 8px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
}
.voltar:hover { border-color: rgba(var(--gold-rgb), 0.35); color: var(--gold); }
.voltar svg {
  width: 16px;
  height: 16px;
}
</style>
