<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useListasStore } from '@/stores/listas'
import { plural } from '@/utils/midia'

/* o id vem da URL (/listas/:id); "quero-ver" é a lista fixa */
const props = defineProps({ id: { type: String, required: true } })
const listas = useListasStore()

const ehQueroVer = computed(() => props.id === 'quero-ver')
const lista = computed(() => (ehQueroVer.value ? null : listas.listaPorId(props.id)))
const nome = computed(() =>
  ehQueroVer.value ? 'Quero ver' : (lista.value?.nome ?? 'Lista não encontrada'),
)
const itens = computed(() => (ehQueroVer.value ? listas.queroVer : (lista.value?.itens ?? [])))
</script>

<template>
  <div class="topo">
    <RouterLink to="/listas" class="voltar">← Listas</RouterLink>
  </div>
  <CabecalhoTela
    :titulo="nome"
    :subtitulo="itens.length ? plural(itens.length, 'título', 'títulos') : 'lista vazia'"
  />
  <div class="estado">
    <h2>Em construção</h2>
    <p>Os itens da lista serão migrados para cá.</p>
  </div>
</template>

<style scoped>
.topo {
  max-width: 620px;
  margin: 0 auto;
  padding: 16px 16px 0;
}
.voltar {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-decoration: none;
}
</style>
