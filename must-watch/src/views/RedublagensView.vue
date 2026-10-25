<script setup>
/*
 * Redublagens: os títulos com mais de uma dublagem brasileira (indices/redublagens, montado pela
 * rotina de domingo). Tocar abre o título já com a comparação das vozes (?comparar=1, que o
 * DubladoresDestaque atende). Busca por título ou estúdio, filtro Filmes/Séries, "carregar mais".
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { carregarRedublagensFirebase } from '@/services/firebase/indices'
import { lerRedublagens, resumoDasVersoes } from '@/utils/redublagens'

const router = useRouter()
const itens = ref([])
const carregando = ref(true)
const falhou = ref(false)
const tipo = ref('todos')

const temOsDois = computed(() => new Set(itens.value.map((i) => i.tipo)).size > 1)
const lista = useListaPesquisavel(itens, {
  textoDe: (i) => [i.titulo, i.ano, ...i.versoes.map((v) => v.estudio)],
  filtro: (i) => tipo.value === 'todos' || i.tipo === tipo.value,
  porPagina: 24,
})
watch(tipo, () => lista.voltarAoInicio())
const total = computed(() => lista.filtrados.value.length)

onMounted(async () => {
  try {
    itens.value = lerRedublagens(await carregarRedublagensFirebase())
  } catch {
    falhou.value = true
  } finally {
    carregando.value = false
  }
})

const abrir = (i) => router.push({ name: 'detalhes', params: { tipo: i.tipo, id: i.id }, query: { comparar: '1' } })
</script>

<template>
  <CabecalhoTela titulo="Redublagens" subtitulo="títulos com mais de uma dublagem" />

  <div class="redublagens m-b-default">
    <BuscaLista v-model="lista.busca.value" :aproximado="lista.aproximado.value" placeholder="Buscar título ou estúdio" rotulo="Buscar redublagens" />
    <div v-if="temOsDois" class="d-flex flex-wrap flex-center gap-sx m-t-default">
      <button class="chip" :class="{ ativo: tipo === 'todos' }" type="button" :aria-pressed="tipo === 'todos'" @click="tipo = 'todos'">Todos</button>
      <button class="chip" :class="{ ativo: tipo === 'filme' }" type="button" :aria-pressed="tipo === 'filme'" @click="tipo = 'filme'">Filmes</button>
      <button class="chip" :class="{ ativo: tipo === 'serie' }" type="button" :aria-pressed="tipo === 'serie'" @click="tipo = 'serie'">Séries</button>
    </div>

    <p v-if="!carregando && itens.length" class="contagem txt-color-muted">{{ total }} {{ total === 1 ? 'título' : 'títulos' }}</p>

    <div v-if="carregando" class="grade d-grid gap-sx m-t-default" aria-busy="true">
      <div v-for="n in 6" :key="n" class="esqueleto radius-default esq-cartao"></div>
    </div>
    <div v-else-if="lista.visiveis.value.length" class="grade d-grid gap-sx">
      <CartaoVoz
        v-for="i in lista.visiveis.value"
        :key="i.chave"
        formato="poster"
        :poster="i.poster || ''"
        :nome="i.titulo"
        :detalhe="`${i.versoes.length} dublagens`"
        :resumo="resumoDasVersoes(i.versoes)"
        :title="`Comparar as dublagens de ${i.titulo}`"
        @click="abrir(i)"
      />
    </div>
    <p v-else class="vazio txt-color-muted m-t-default">
      {{ falhou ? 'Não foi possível carregar agora. Tente de novo mais tarde.'
        : itens.length ? 'Nenhum título encontrado para essa busca.' : 'Nenhuma redublagem cadastrada ainda.' }}
    </p>

    <div v-if="lista.restantes.value > 0" class="d-flex flex-center m-t-default">
      <button class="btn primary-line" type="button" @click="lista.carregarMais()">Carregar mais ({{ lista.restantes.value }})</button>
    </div>
  </div>
</template>

<style scoped>
.redublagens { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin-inline: auto; }
.redublagens :deep(.busca-lista) { margin: 0; }
.contagem { margin: 16px 4px 8px; font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
/* a mesma grade dos personagens na Busca: dois por linha no computador, um no celular */
.grade { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.esq-cartao { height: 104px; }
.vazio { text-align: center; font-size: 13px; }
@media (max-width: 760px) {
  .grade { grid-template-columns: minmax(0, 1fr); }
}
</style>
