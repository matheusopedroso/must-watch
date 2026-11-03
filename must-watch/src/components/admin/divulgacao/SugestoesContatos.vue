<script setup>
/*
 * Divulgação → Contatos → "Sugestões do app": os dubladores com mais títulos no Must Watch que
 * ainda não estão na lista (vozesSugeridas, utils/contatosDivulgacao.js). "Adicionar" cria o contato
 * já com a página ligada; "Dispensar" esconde neste aparelho (mustwatch:contatos-dispensados).
 * A lista em si é a VozesDoApp.vue (a mesma da busca por nome dos Contatos).
 * Sem leitura a mais: a lista de dubladores que o app já guarda por 1 dia.
 */
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDubladoresStore } from '@/stores/dubladores'
import { vozesSugeridas } from '@/utils/contatosDivulgacao'
import VozesDoApp from './VozesDoApp.vue'

const props = defineProps({
  contatos: { type: Array, required: true },
  ocupado: { type: [String, null], default: null },
})
const emit = defineEmits(['adicionar'])
const dubladores = useDubladoresStore()
const dispensados = useLocalStorage('mustwatch:contatos-dispensados', [])

const sugestoes = computed(() => vozesSugeridas(props.contatos, dubladores.itens, { dispensados: dispensados.value }))
const dispensar = (d) => { dispensados.value = [...dispensados.value, String(d.id)].slice(-500) }
</script>

<template>
  <section v-if="sugestoes.length" class="cartao">
    <details>
      <summary class="d-flex flex-wrap align-center gap-sx">
        <h2 class="m-0">Sugestões do app</h2>
        <span class="selo">{{ sugestoes.length }}</span>
      </summary>
      <p class="texto m-t-default">
        Os dubladores com mais títulos no Must Watch que ainda não estão na lista. Entram já com a página ligada; confira nas
        redes se a pessoa posta antes de abordar.
      </p>
      <VozesDoApp :vozes="sugestoes" :ocupado="ocupado" dispensavel @adicionar="emit('adicionar', $event)" @dispensar="dispensar" />
    </details>
  </section>
</template>

<style scoped>
summary { cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary::after { content: '▾'; margin-left: auto; color: var(--muted); }
details[open] summary::after { content: '▴'; }
</style>
