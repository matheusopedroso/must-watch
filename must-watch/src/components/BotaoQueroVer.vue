<script setup>
/*
 * "Quero ver": o marcador (guardar para ver depois), o ícone que a maioria dos apps usa para isso.
 * Antes era um coração, que quase todo mundo lê como "favorito/curti". As listas usam o ícone de
 * lista com "+" (BotaoLista.vue).
 */
import { usePulo, vibrar } from '@/composables/useFeedback'
import { computed } from 'vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
})
const listas = useListasStore()
const ligado = computed(() => listas.estaEmQueroVer(props.midia.chave))
const pulou = usePulo(ligado, 500) // 500ms: tempo do estouro terminar
const ui = useUiStore()
// visitante (página aberta): o convite do beta, em vez de guardar num lugar que ele não vê depois
async function clicar() {
  if (!(await ui.exigirLogin('queroVer', clicar))) return
  vibrar()
  listas.alternarQueroVer(props.midia)
}
</script>

<template>
  <button
    class="botao-redondo"
    :class="{ on: ligado, grande, pulou }"
    :aria-label="ligado ? 'Tirar de Quero ver' : 'Quero ver'"
    :title="ligado ? 'Tirar de Quero ver' : 'Quero ver'"
    @click.stop="clicar"
  >
    <svg aria-hidden="true" class="marcador traco" viewBox="0 0 24 24">
      <path d="M6 3.5h12v17l-6-4-6 4z" />
    </svg>
    <!-- estouro ao marcar: 8 faíscas saindo do centro do marcador (só ao ligar) -->
    <span v-if="pulou" class="estouro" aria-hidden="true">
      <i v-for="n in 8" :key="n" :style="{ '--angulo': `${n * 45}deg` }" />
    </span>
  </button>
</template>

<style scoped>
.on svg path {
  fill: var(--gold);
  stroke: var(--gold);
}
/* marcador e estouro na mesma célula do botão (que é grid): o estouro nasce do centro */
.marcador, .estouro { grid-area: 1 / 1; }
.estouro { position: relative; width: 0; height: 0; pointer-events: none; }
.estouro i {
  position: absolute; left: -2px; top: -2px; width: 4px; height: 4px; border-radius: 50%;
  background: var(--gold); opacity: 0;
  transform: rotate(var(--angulo)) translateY(0);
  animation: faisca 0.45s ease-out forwards;
}
.estouro i:nth-child(even) { background: #f0d58c; width: 3px; height: 3px; }
@keyframes faisca {
  0% { opacity: 1; transform: rotate(var(--angulo)) translateY(-6px) scale(1); }
  100% { opacity: 0; transform: rotate(var(--angulo)) translateY(-20px) scale(0.4); }
}
@media (prefers-reduced-motion: reduce) { .estouro { display: none; } }
</style>
