<script setup>
/*
 * Uma categoria do Bolão do Oscar (views/BolaoView.vue): o nome, quanto vale e os indicados em grade
 * (components/bolao/OpcaoBolao.vue). O palpite é um só por categoria; tocar no escolhido desmarca.
 */
import { computed } from 'vue'
import OpcaoBolao from './OpcaoBolao.vue'
import { useColunasGrade } from '@/composables/useColunasGrade'
import { plural } from '@/utils/numeros'

const props = defineProps({
  categoria: { type: Object, required: true }, // utils/bolao.js → categoriasDoBolao
  palpite: { type: String, default: '' },
  fechado: { type: Boolean, default: false },
  vencedores: { type: Array, default: () => [] }, // os ids de quem venceu (vazio: ainda não saiu)
})
defineEmits(['escolher'])

// compacta: os 5 a 10 indicados de uma categoria cabem numa linha ou duas
const { estilo: colunas } = useColunasGrade({ densidadeFixa: () => 'compacto' })
const apurada = computed(() => props.vencedores.length > 0)
const acertou = computed(() => apurada.value && props.vencedores.includes(props.palpite))
const situacao = computed(() => {
  if (apurada.value) return props.palpite ? (acertou.value ? `acertou · +${plural(props.categoria.peso, 'ponto', 'pontos')}` : 'errou') : 'sem palpite'
  return props.palpite ? 'palpite feito' : ''
})
// o selo de vencedor só com a categoria apurada (antes da cerimônia, ninguém venceu ainda)
const indicados = computed(() => props.categoria.indicados.map((i) => ({ ...i, venceu: props.vencedores.includes(i.id) })))
</script>

<template>
  <section class="categoria-bolao" :aria-labelledby="`bolao-${categoria.chave}`">
    <header class="d-flex flex-wrap align-center gap-sx m-b-default">
      <h3 :id="`bolao-${categoria.chave}`" class="m-0">{{ categoria.nome }}</h3>
      <span class="peso radius-pilula">{{ plural(categoria.peso, 'ponto', 'pontos') }}</span>
      <span v-if="situacao" class="situacao" :class="{ acertou, errou: apurada && palpite && !acertou }">{{ situacao }}</span>
    </header>
    <div class="grade-colunas" :style="colunas">
      <OpcaoBolao
        v-for="i in indicados"
        :key="i.id"
        :indicado="i"
        :escolhido="palpite === i.id"
        :fechado="fechado"
        :apurada="apurada"
        @escolher="$emit('escolher', categoria.chave, $event)"
      />
    </div>
  </section>
</template>

<style scoped>
.categoria-bolao h3 { font-family: var(--display); font-size: 1.25rem; }
.peso { padding: 4px 8px; border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold); font-size: var(--texto-min); font-weight: 800; }
.situacao { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.situacao.acertou { color: var(--teal); }
.situacao.errou { color: var(--erro); }
</style>
