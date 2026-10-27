<script setup>
/*
 * Fecho da vitrine: os números do app (o que já está cadastrado) e o convite de novo.
 * Vida: os números contam de 0 até o valor quando o bloco aparece (composables/useContagem.js).
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useIntersectionObserver } from '@vueuse/core'
import vRevelar from '@/diretivas/revelar'
import { useContagem } from '@/composables/useContagem'
import { numeroRedondo } from '@/utils/vitrine'

const props = defineProps({ numeros: { type: Object, default: () => ({ titulos: 0, vozes: 0, estudios: 0 }) } })

const bloco = ref(null)
const visivel = ref(false)
const { stop } = useIntersectionObserver(bloco, ([e]) => {
  if (!e?.isIntersecting) return
  visivel.value = true
  stop()
}, { threshold: 0.3 })

const titulos = useContagem(() => props.numeros.titulos, visivel)
const vozes = useContagem(() => props.numeros.vozes, visivel)
const estudios = useContagem(() => props.numeros.estudios, visivel)
// só os que já chegaram (sem "0 títulos" enquanto carrega)
const itens = computed(() => [
  [props.numeros.titulos, titulos.value, 'títulos com a dublagem cadastrada'],
  [props.numeros.vozes, vozes.value, 'dubladores e dubladoras'],
  [props.numeros.estudios, estudios.value, 'estúdios de dublagem'],
].filter(([alvo]) => alvo > 0))
</script>

<template>
  <section ref="bloco" v-revelar class="chamada d-grid gap-md txt-align-center p-lg radius-md" aria-labelledby="chamada-titulo">
    <ul v-if="itens.length" class="numeros d-flex flex-wrap justify-center gap-lg m-0 p-0">
      <li v-for="[alvo, agora, rotulo] in itens" :key="rotulo" class="d-grid">
        <!-- o leitor de tela lê o número final, não a contagem -->
        <strong :aria-label="numeroRedondo(alvo)">{{ numeroRedondo(agora) }}</strong>
        <span class="txt-color-muted">{{ rotulo }}</span>
      </li>
    </ul>
    <div class="d-grid gap-sx">
      <h2 id="chamada-titulo" class="m-0 titulo-vitrine">Entre no beta</h2>
      <p class="m-0 txt-color-muted">O Must Watch está em beta fechado e cresce com a ajuda de quem usa. Peça um convite ou entre com o seu código.</p>
    </div>
    <div class="d-flex flex-wrap justify-center gap-sx">
      <RouterLink class="btn primary radius-md medium brilho" :to="{ name: 'entrar', query: { lista: '1' } }">Pedir convite</RouterLink>
      <RouterLink class="btn contorno radius-md medium" :to="{ name: 'entrar' }">Já tenho convite</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.chamada { position: relative; overflow: hidden; background: radial-gradient(ellipse at 50% 0%, rgba(var(--gold-rgb), 0.14), rgba(var(--cream-rgb), 0.03) 70%); border: 1px solid rgba(var(--gold-rgb), 0.25); }
/* um brilho que gira devagar atrás de tudo */
.chamada::before {
  content: ''; position: absolute; inset: -50%; pointer-events: none; opacity: 0.5;
  background: conic-gradient(from 0deg, transparent 0 70%, rgba(var(--gold-rgb), 0.16) 85%, transparent 100%);
  animation: gira 14s linear infinite;
}
.chamada > * { position: relative; }
@keyframes gira { to { transform: rotate(1turn); } }
.numeros { list-style: none; }
strong { font-family: var(--display); font-size: 32px; line-height: 1.1; color: var(--gold); font-variant-numeric: tabular-nums; }
span { font-size: 13px; }
p { max-width: 560px; margin-inline: auto; line-height: 1.6; }
@media (prefers-reduced-motion: reduce) { .chamada::before { animation: none; } }
</style>
