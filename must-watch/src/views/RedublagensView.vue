<script setup>
/*
 * Redublagens: os títulos com mais de uma dublagem brasileira (indices/redublagens, montado pela
 * rotina de domingo), no padrão das telas de conteúdo: TopoPagina (Filmes/Séries em abas),
 * BarraFiltros (busca) e a grade de cartões de título (GradeMidias, 6 por linha) — o selo do
 * microfone com quantas dublagens já vem no cartão, e embaixo dele os estúdios e os anos.
 * Tocar abre o título já com a comparação das vozes (?comparar=1, que o DubladoresDestaque atende).
 * Carrega de 48 em 48, sozinho ao chegar perto do fim.
 */
import { computed, onMounted, ref, watch } from 'vue'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import Abas from '@/components/Abas.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { carregarRedublagensFirebase } from '@/services/firebase/indices'
import { lerRedublagens, resumoDasVersoes } from '@/utils/redublagens'

const itens = ref([])
const carregando = ref(true)
const falhou = ref(false)
const tipo = ref('todos')

const temOsDois = computed(() => new Set(itens.value.map((i) => i.tipo)).size > 1)
const abasTipo = computed(() => [
  { id: 'todos', rotulo: 'Todos', total: itens.value.length },
  { id: 'filme', rotulo: 'Filmes', total: itens.value.filter((i) => i.tipo === 'filme').length },
  { id: 'serie', rotulo: 'Séries', total: itens.value.filter((i) => i.tipo === 'serie').length },
])
const lista = useListaPesquisavel(itens, {
  textoDe: (i) => [i.titulo, i.ano, ...i.versoes.map((v) => v.estudio)],
  filtro: (i) => tipo.value === 'todos' || i.tipo === tipo.value,
  porPagina: 48,
})
watch(tipo, () => lista.voltarAoInicio())
const resumo = computed(() => {
  const n = lista.filtrados.value.length
  return itens.value.length ? `${n.toLocaleString('pt-BR')} ${n === 1 ? 'título' : 'títulos'}` : ''
})

onMounted(async () => {
  try {
    // o cartão abre o título já na comparação das vozes (ui.abrirDetalhes → midia.abrirCom)
    itens.value = lerRedublagens(await carregarRedublagensFirebase()).map((i) => ({ ...i, abrirCom: { comparar: '1' } }))
  } catch {
    falhou.value = true
  } finally {
    carregando.value = false
  }
})
</script>

<template>
  <TopoPagina titulo="Redublagens" :resumo="resumo" descricao="Filmes e séries com mais de uma dublagem brasileira: toque num título para comparar as vozes de cada versão.">
    <template v-if="temOsDois" #direita><Abas v-model="tipo" :abas="abasTipo" rotulo="Tipo de título" direita /></template>
  </TopoPagina>

  <BarraFiltros>
    <BuscaLista v-model="lista.busca.value" class="busca" :aproximado="lista.aproximado.value" placeholder="Buscar título ou estúdio" rotulo="Buscar redublagens" />
  </BarraFiltros>

  <GradeMidias v-if="carregando" :esqueletos="12" formato-fixo="poster" densidade-fixa="padrao" />
  <GradeMidias v-else-if="lista.visiveis.value.length" :midias="lista.visiveis.value" formato-fixo="poster" densidade-fixa="padrao">
    <!-- embaixo do cartão: os estúdios e os anos de cada versão -->
    <template #extra="{ midia }"><small class="versoes">{{ resumoDasVersoes(midia.versoes) }}</small></template>
  </GradeMidias>
  <p v-else class="vazio txt-color-muted">
    {{ falhou ? 'Não foi possível carregar agora. Tente de novo mais tarde.'
      : itens.length ? 'Nenhum título encontrado para essa busca.' : 'Nenhuma redublagem cadastrada ainda.' }}
  </p>

  <div v-if="lista.restantes.value > 0" class="mais d-flex justify-center">
    <BotaoCarregarMais automatico :restantes="lista.restantes.value" @carregar="lista.carregarMais()" />
  </div>
</template>

<style scoped>
.busca { width: min(400px, 100%); }
.busca :deep(.busca-lista) { margin: 0; }
.versoes {
  display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  padding-inline: 4px; /* alinha com o nome e o ano do cartão */
  color: var(--muted); font-family: var(--ui); font-size: 12px; line-height: 1.4;
}
.mais { margin: 24px 0 48px; }
.vazio { padding-top: 32px; text-align: center; font-size: 13px; }
</style>
