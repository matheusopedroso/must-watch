<script setup>
/* Aba "Títulos dublados": obras em que esta pessoa dublou; os atores abrem no modal. */
import { computed, ref, watch } from 'vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import FiltroTipo from '@/components/FiltroTipo.vue'

const props = defineProps({
  titulos: { type: Array, required: true },
  nomePessoa: { type: String, default: '' },
  infinita: { type: Boolean, default: false }, // rolagem infinita (a tela "Ver tudo" da pessoa)
})
const emit = defineEmits(['abrir'])

const tipo = ref('todos') // todos | filme | serie
const lista = useListaPesquisavel(computed(() => props.titulos), {
  textoDe: (t) => [t.titulo, ...t.atores.flatMap((a) => [a.nome, a.personagem])],
  filtro: (t) => tipo.value === 'todos' || t.tipo === tipo.value,
})
watch(tipo, () => lista.voltarAoInicio())
// Tudo/Filmes/Séries só quando a lista tem os dois tipos
const filtroUtil = computed(() => props.titulos.some((t) => t.tipo === 'filme') && props.titulos.some((t) => t.tipo === 'serie'))

const resumoAtores = (t) => {
  const [primeiro, ...outros] = t.atores
  const nome = primeiro.personagem ? `${primeiro.nome} como ${primeiro.personagem}` : primeiro.nome
  const base = primeiro.observacao ? `${nome} (${primeiro.observacao})` : nome
  return outros.length ? `${base} +${outros.length}` : base
}
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel rotulo="Títulos dublados" :total="lista.filtrados.value.length" singular="título" plural="títulos">
      <FiltroTipo v-if="filtroUtil" v-model="tipo" />
    </CabecalhoPainel>

    <BuscaLista v-model="lista.busca.value" :aproximado="lista.aproximado.value" placeholder="Buscar por título, ator ou personagem" rotulo="Buscar nos títulos dublados" />

    <div v-if="lista.visiveis.value.length" class="lista-vozes">
      <CartaoVoz
        v-for="t in lista.visiveis.value"
        :key="t.chave"
        :title="`Ver quem ${nomePessoa} dublou em ${t.titulo}`"
        :nome="t.titulo"
        :detalhe="[t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ')"
        :resumo="resumoAtores(t)"
        formato="poster"
        :poster="t.poster"
        @click="emit('abrir', t)"
      />
    </div>
    <p v-else class="vazio">Nenhum título encontrado{{ lista.busca.value ? ' para essa busca' : '' }}.</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>
