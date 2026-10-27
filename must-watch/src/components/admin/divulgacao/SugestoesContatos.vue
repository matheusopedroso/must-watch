<script setup>
/*
 * Divulgação → Contatos → "Sugestões do app": os dubladores com mais títulos no Must Watch que
 * ainda não estão na lista (vozesSugeridas, utils/contatosDivulgacao.js). "Adicionar" cria o contato
 * já com a página ligada; "Dispensar" esconde neste aparelho (mustwatch:contatos-dispensados).
 * Sem leitura a mais: a lista de dubladores que o app já guarda por 1 dia.
 */
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDubladoresStore } from '@/stores/dubladores'
import { vozesSugeridas } from '@/utils/contatosDivulgacao'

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
      <ul class="sugestoes d-grid gap-sx">
        <li v-for="d in sugestoes" :key="d.id" class="sugestao d-flex flex-wrap align-center gap-sx p-default">
          <div class="info d-grid">
            <strong>{{ d.nome }}</strong>
            <small>{{ d.obras }} títulos<template v-if="d.titulos?.length"> · {{ d.titulos.slice(0, 3).join(', ') }}</template></small>
          </div>
          <div class="d-flex gap-sx m-l-auto">
            <button class="link" type="button" @click="dispensar(d)">dispensar</button>
            <button class="btn-secundario" type="button" :disabled="ocupado === `sugestao-${d.id}`" @click="emit('adicionar', d)">Adicionar</button>
          </div>
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
summary { cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary::after { content: '▾'; margin-left: auto; color: var(--muted); }
details[open] summary::after { content: '▴'; }
.sugestoes { list-style: none; margin: 0; padding: 0; }
.sugestao { border-radius: 14px; border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); }
.info { min-width: 0; flex: 1 1 240px; gap: 4px; }
.info strong { font-size: 14px; }
.info small { color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 11.5px; text-decoration: underline; cursor: pointer; }
</style>
