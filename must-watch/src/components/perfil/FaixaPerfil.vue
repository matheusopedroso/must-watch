<script setup>
/*
 * Uma faixa do Perfil (PainelPerfil.vue): título, quantos são e "Ver tudo" (que leva à tela
 * completa), e os itens num trilho com setas (TrilhoComSetas.vue). Cada filho do slot é um item.
 */
import { RouterLink } from 'vue-router'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

defineProps({
  id: { type: String, required: true },
  titulo: { type: String, required: true },
  total: { type: Number, default: 0 },
  para: { type: [Object, String], default: null }, // a tela completa
  largura: { type: String, default: '152px' },
  larguraMovel: { type: String, default: 'calc((100% - 8px) / 2)' }, // celular: 2 por linha
})
</script>

<template>
  <section class="faixa d-grid gap-default" :aria-labelledby="`${id}-titulo`">
    <header class="d-flex align-center justify-between gap-default">
      <h2 :id="`${id}-titulo`" class="titulo-secao d-flex align-center gap-sx">
        {{ titulo }}<span v-if="total" class="total">{{ total.toLocaleString('pt-BR') }}</span>
      </h2>
      <RouterLink v-if="para" :to="para" class="ver">Ver tudo</RouterLink>
    </header>
    <TrilhoComSetas :largura="largura" :largura-movel="larguraMovel" espaco="16px" espaco-movel="8px" :rotulo="titulo">
      <slot />
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.total { color: var(--muted); font-family: var(--ui); font-size: 14px; font-weight: 700; }
.ver {
  flex: 0 0 auto; color: var(--gold); font-family: var(--ui); font-size: 12px; font-weight: 800;
  letter-spacing: 0.08em; text-decoration: none; text-transform: uppercase;
}
.ver:hover { color: var(--cream); }
</style>
