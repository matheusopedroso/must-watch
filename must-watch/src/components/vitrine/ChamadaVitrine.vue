<script setup>
/* Fecho da vitrine: os números do app (o que já está cadastrado) e o convite de novo. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { numeroRedondo } from '@/utils/vitrine'

const props = defineProps({ numeros: { type: Object, default: () => ({ titulos: 0, vozes: 0, estudios: 0 }) } })
// só os que já chegaram (sem "0 títulos" piscando enquanto carrega)
const itens = computed(() => [
  [props.numeros.titulos, 'títulos com a dublagem cadastrada'],
  [props.numeros.vozes, 'dubladores e dubladoras'],
  [props.numeros.estudios, 'estúdios de dublagem'],
].filter(([n]) => n > 0))
</script>

<template>
  <section class="chamada d-grid gap-md txt-align-center p-lg radius-md" aria-labelledby="chamada-titulo">
    <ul v-if="itens.length" class="numeros d-flex flex-wrap justify-center gap-lg m-0 p-0">
      <li v-for="[n, rotulo] in itens" :key="rotulo" class="d-grid">
        <strong>{{ numeroRedondo(n) }}</strong>
        <span class="txt-color-muted">{{ rotulo }}</span>
      </li>
    </ul>
    <div class="d-grid gap-sx">
      <h2 id="chamada-titulo" class="m-0 titulo-vitrine">Entre no beta</h2>
      <p class="m-0 txt-color-muted">O Must Watch está em beta fechado e cresce com a ajuda de quem usa. Peça um convite ou entre com o seu código.</p>
    </div>
    <div class="d-flex flex-wrap justify-center gap-sx">
      <RouterLink class="btn primary radius-md medium" :to="{ name: 'entrar', query: { lista: '1' } }">Pedir convite</RouterLink>
      <RouterLink class="btn contorno radius-md medium" :to="{ name: 'entrar' }">Já tenho convite</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.chamada { background: radial-gradient(ellipse at 50% 0%, rgba(var(--gold-rgb), 0.14), rgba(244, 237, 224, 0.03) 70%); border: 1px solid rgba(var(--gold-rgb), 0.25); }
.numeros { list-style: none; }
strong { font-family: var(--display); font-size: 32px; line-height: 1.1; color: var(--gold); }
span { font-size: 13px; }
p { max-width: 560px; margin-inline: auto; line-height: 1.6; }
</style>
