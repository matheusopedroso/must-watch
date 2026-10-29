<script setup>
/*
 * A marca de um plano: o hexágono na cor dele com a letra dentro (P de Pro, C de Cinéfilo).
 * Letra e cor vêm de utils/planos.js (PLANOS), a mesma identidade em todo o app:
 *   SeloPlano.vue   ao lado do recurso pago (qual plano libera)
 *   PlanosView.vue  no cartão de cada plano e no "Você está no…"
 *   HeroPerfil.vue  ao lado do nome de quem assina
 *
 *   <HexagonoPlano plano="pro" />                 24px de altura, com o nome para o leitor de tela
 *   <HexagonoPlano plano="cinefilo" :tamanho="48" />
 *   <HexagonoPlano :plano="null" decorativo />    null = desligado em todos (traço cinza);
 *                                                 decorativo = quem envolve já diz o nome
 */
import { computed } from 'vue'
import { identidadeDoPlano } from '@/utils/planos'

const props = defineProps({
  plano: { type: String, default: null },
  tamanho: { type: Number, default: 24 }, // altura em px (a largura acompanha)
  decorativo: { type: Boolean, default: false },
})

const id = computed(() => identidadeDoPlano(props.plano))
const estilo = computed(() => ({
  '--cor-plano': id.value.cor,
  width: `${Math.round((props.tamanho * 22) / 24)}px`,
  height: `${props.tamanho}px`,
  fontSize: `${Math.round(props.tamanho * 0.46)}px`,
}))
</script>

<template>
  <span
    class="hexagono-plano"
    :style="estilo"
    :role="decorativo ? undefined : 'img'"
    :aria-label="decorativo ? undefined : `Plano ${id.nome}`"
    :aria-hidden="decorativo ? 'true' : undefined"
  >
    <svg viewBox="0 0 22 24" aria-hidden="true">
      <path d="M11 1.5 20 6.75v10.5L11 22.5 2 17.25V6.75Z" />
    </svg>
    <span class="letra" aria-hidden="true">{{ id.letra }}</span>
  </span>
</template>

<style scoped>
/* o hexágono e a letra no mesmo lugar */
.hexagono-plano { display: inline-grid; flex: 0 0 auto; color: rgb(var(--cor-plano)); vertical-align: middle; }
.hexagono-plano > * { grid-area: 1 / 1; }
svg { width: 100%; height: 100%; overflow: visible; }
path {
  fill: rgba(var(--cor-plano), 0.16);
  stroke: rgb(var(--cor-plano));
  stroke-width: 1.5;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  transition: fill 0.15s;
}
.letra { place-self: center; font-family: var(--ui); font-weight: 800; line-height: 1; }
</style>
