<script setup>
/*
 * Escolher de meia a 5 estrelas: tocar na metade esquerda de uma estrela dá a meia, na direita a
 * inteira; com o mouse, as estrelas acompanham antes do clique. No teclado, é um "slider": as
 * setas sobem e descem de meia em meia.
 *   <SeletorEstrelas v-model="nota" rotulo="Sua nota" />
 *   <SeletorEstrelas v-model="dublagem" rotulo="Nota da dublagem" limpavel />   (× volta a "sem nota")
 * O valor é em estrelas (0,5 a 5) ou null. O desenho é o das estrelas (assets/components/_estrelas.scss).
 */
import { computed, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { estrelasComVirgula, estrelasDe, passoDeEstrela, valorNaEstrela } from '@/utils/listaAvaliacoes'

const modelo = defineModel({ type: Number, default: null })
defineProps({
  rotulo: { type: String, required: true },
  limpavel: { type: Boolean, default: false },
})

const sob = ref(null) // o valor sob o mouse (prévia)
const mostrado = computed(() => sob.value ?? modelo.value ?? 0)
const estados = computed(() => estrelasDe(mostrado.value))

function valorDo(evento, posicao) {
  const r = evento.currentTarget.getBoundingClientRect()
  return valorNaEstrela(posicao, (evento.clientX - r.left) / r.width)
}
function aoMover(evento, posicao) {
  if (evento.pointerType === 'mouse') sob.value = valorDo(evento, posicao)
}
function aoTeclar(evento) {
  const direcao = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[evento.key]
  if (direcao) { evento.preventDefault(); modelo.value = passoDeEstrela(modelo.value, direcao) }
  else if (evento.key === 'Home') { evento.preventDefault(); modelo.value = 0.5 }
  else if (evento.key === 'End') { evento.preventDefault(); modelo.value = 5 }
}
</script>

<template>
  <span class="seletor-estrelas d-inline-flex align-center gap-sx">
    <span
      class="estrelas alvo"
      role="slider"
      tabindex="0"
      :aria-label="rotulo"
      aria-valuemin="0.5"
      aria-valuemax="5"
      :aria-valuenow="modelo ?? undefined"
      :aria-valuetext="modelo ? `${estrelasComVirgula(modelo)} de 5 estrelas` : 'sem nota'"
      @keydown="aoTeclar"
      @pointerleave="sob = null"
    >
      <span
        v-for="(e, i) in estados"
        :key="i"
        class="estrela"
        :class="e"
        @pointermove="aoMover($event, i + 1)"
        @click="modelo = valorDo($event, i + 1)"
      >
        <IconeApp nome="estrela" class="estrela-fundo" />
        <span class="estrela-cheio"><IconeApp nome="estrela" /></span>
      </span>
    </span>
    <b v-if="mostrado" class="valor">{{ estrelasComVirgula(mostrado) }}</b>
    <button v-if="limpavel && modelo" class="limpar" type="button" :aria-label="`Tirar a ${rotulo.toLowerCase()}`" @click="modelo = null">
      <IconeApp nome="fechar" />
    </button>
  </span>
</template>

<style scoped>
.alvo { gap: 4px; cursor: pointer; touch-action: manipulation; border-radius: var(--raio-sx); }
.alvo:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
/* a estrela sob o mouse cresce um pouco: dá para ver qual metade vai */
.alvo .estrela { transition: transform 0.12s ease; }
.alvo .estrela:hover { transform: scale(1.12); }
.valor { min-width: 2.2em; color: var(--gold); font-family: var(--ui); font-size: 0.875rem; font-weight: 800; }
.limpar {
  display: inline-grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.08); color: var(--muted); cursor: pointer;
}
.limpar:hover { color: var(--cream); }
.limpar svg { width: 12px; height: 12px; }
@media (prefers-reduced-motion: reduce) { .alvo .estrela { transition: none; } }
</style>
