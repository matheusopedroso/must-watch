<script setup>
/*
 * Escolher VÁRIOS títulos (os filmes da vida, as séries da vida — Editar perfil): os escolhidos
 * em linhas (pôster, nome, ano e "Tirar") e, embaixo, a busca para adicionar mais, até `max`.
 * A busca é a do EscolherTitulo.vue (um de cada vez); o que volta dela entra no fim da lista.
 *   <EscolherTitulos v-model="rascunho.filmes" tipo="filme" rotulo="Filmes da vida" :max="5" />
 */
import { computed } from 'vue'
import EscolherTitulo from '@/components/ajustes/EscolherTitulo.vue'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  tipo: { type: String, default: 'filme' },
  rotulo: { type: String, required: true },
  max: { type: Number, default: 5 },
})
const emit = defineEmits(['update:modelValue'])

const lista = computed(() => props.modelValue || [])
const cabe = computed(() => lista.value.length < props.max)
const umNovo = computed(() => (props.tipo === 'serie' ? 'uma série' : 'um filme'))

function adicionar(titulo) {
  if (!titulo || lista.value.some((t) => t.chave === titulo.chave) || !cabe.value) return
  emit('update:modelValue', [...lista.value, titulo])
}
const tirar = (chave) => emit('update:modelValue', lista.value.filter((t) => t.chave !== chave))
</script>

<template>
  <div class="escolher-varios d-grid gap-sx">
    <p class="rotulo m-0">{{ rotulo }} <span class="quantos">{{ lista.length }} de {{ max }}</span></p>

    <ul v-if="lista.length" class="escolhidos d-grid gap-sx lista-limpa">
      <li v-for="t in lista" :key="t.chave" class="escolhido d-flex align-center gap-default p-sx radius-sx">
        <img v-if="t.poster" class="capa radius-sx" :src="imagem(t.poster, 'm')" :alt="`Pôster de ${t.titulo}`" loading="lazy" />
        <span v-else class="capa capa-vazia radius-sx" aria-hidden="true" />
        <span class="dados">
          <strong>{{ t.titulo }}</strong>
          <small v-if="t.ano">{{ t.ano }}</small>
        </span>
        <button type="button" class="btn-link m-l-auto" :aria-label="`Tirar ${t.titulo}`" @click="tirar(t.chave)">Tirar</button>
      </li>
    </ul>

    <!-- a busca para mais um (some no limite) -->
    <EscolherTitulo
      v-if="cabe"
      :model-value="null"
      :tipo="tipo"
      :rotulo="`Adicionar a ${rotulo.toLowerCase()}`"
      sem-rotulo
      :texto-vazio="lista.length ? `+ Adicionar ${umNovo}` : `Escolher ${umNovo}`"
      @update:model-value="adicionar"
    />
  </div>
</template>

<style scoped>
.rotulo { color: var(--muted); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.quantos { margin-left: 8px; letter-spacing: 0; text-transform: none; font-weight: 500; }
.escolhido {
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.03);
}
.capa { width: 40px; height: 60px; object-fit: cover; flex: 0 0 auto; }
.capa-vazia { background: var(--ink-3); }
.dados { display: grid; min-width: 0; }
.dados strong { font-size: 0.875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dados small { color: var(--muted); font-size: 0.75rem; }
</style>
