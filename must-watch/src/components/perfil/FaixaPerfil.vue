<script setup>
/*
 * Uma faixa do Perfil (PainelPerfil.vue): título, quantos são e "Ver tudo" (que leva à tela
 * completa), e os itens num trilho com setas (TrilhoComSetas.vue). Cada filho do slot é um item.
 * Slots opcionais: "acao" no lugar do "Ver tudo" (ex.: "Editar") e "sub" entre o título e o trilho.
 */
import { RouterLink } from 'vue-router'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { numero } from '@/utils/numeros'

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
        {{ titulo }}<span v-if="total" class="total">{{ numero(total) }}</span>
      </h2>
      <slot name="acao"><RouterLink v-if="para" :to="para" class="cabecalho-secao-link">Ver tudo</RouterLink></slot>
    </header>
    <slot name="sub" />
    <TrilhoComSetas :largura="largura" :largura-movel="larguraMovel" espaco="16px" espaco-movel="8px" :rotulo="titulo">
      <slot />
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.total { color: var(--muted); font-family: var(--ui); font-size: 0.875rem; font-weight: 700; }
</style>
