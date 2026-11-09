<script setup>
/*
 * "Títulos dublados" na tela "Ver tudo" da pessoa (TrabalhosPessoaView): uma grade só de pôsteres
 * (RetratoVoz.vue em formato pôster; o nome e "Voz de <personagem>" vão na dica) e, no canto, quantos
 * personagens ela fez ali quando é mais de um; busca, Tudo/Filmes/Séries, "Com personagens" (só os
 * títulos com o rosto dos personagens no pôster: com 300+ títulos, eles se perdiam na grade) e
 * "Carregar mais" (de 48 em 48; com `infinita`, sozinho). Tocar abre quem ela dublou no título (emite `abrir`).
 */
import { computed, ref, watch } from 'vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import RetratoVoz from './RetratoVoz.vue'
import PilhaPersonagens from '@/components/PilhaPersonagens.vue'
import { personagensDoTitulo } from '@/utils/detalhesPessoa'
import FiltroTipo from '@/components/FiltroTipo.vue'

const props = defineProps({
  titulos: { type: Array, required: true },
  nomePessoa: { type: String, default: '' },
  infinita: { type: Boolean, default: false }, // rolagem infinita (a tela "Ver tudo" da pessoa)
})
const emit = defineEmits(['abrir'])

const tipo = ref('todos') // todos | filme | serie
// "Com personagens": só os títulos com o rosto de algum personagem (o chip só aparece se houver algum)
const temRosto = (t) => personagensDoTitulo(t, 1).length > 0
const totalComRosto = computed(() => props.titulos.filter(temRosto).length)
const soComRosto = ref(false)
const lista = useListaPesquisavel(computed(() => props.titulos), {
  textoDe: (t) => [t.titulo, ...t.atores.flatMap((a) => [a.nome, a.personagem]), t.vozesAdicionais ? 'vozes adicionais' : ''],
  filtro: (t) => (tipo.value === 'todos' || t.tipo === tipo.value) && (!soComRosto.value || temRosto(t)),
  porPagina: 48,
})
watch([tipo, soComRosto], () => lista.voltarAoInicio())
// Tudo/Filmes/Séries só quando a lista tem os dois tipos
const filtroUtil = computed(() => props.titulos.some((t) => t.tipo === 'filme') && props.titulos.some((t) => t.tipo === 'serie'))

// "Voz de Daphne" (o personagem; sem ele, o ator) e, no canto, "2 personagens" quando é mais de um
const vozDe = (t) => {
  const a = t.atores?.[0]
  if (a) return `Voz de ${a.personagem || a.nome}`
  return t.vozesAdicionais ? 'Vozes adicionais' : ''
}
const seloDe = (t) => (t.atores?.length > 1 ? `${t.atores.length} personagens` : '')
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel rotulo="Títulos dublados" :total="lista.filtrados.value.length" singular="título" plural="títulos">
      <div class="d-flex flex-wrap align-center gap-sx">
        <button
          v-if="totalComRosto"
          class="chip"
          :class="{ ativo: soComRosto }"
          type="button"
          :aria-pressed="soComRosto"
          :title="`Só os títulos com a foto dos personagens (${totalComRosto})`"
          @click="soComRosto = !soComRosto"
        >Com personagens · {{ totalComRosto }}</button>
        <i v-if="totalComRosto && filtroUtil" class="divisor-filtros" aria-hidden="true" />
        <FiltroTipo v-if="filtroUtil" v-model="tipo" />
      </div>
    </CabecalhoPainel>

    <BuscaLista v-model="lista.busca.value" :aproximado="lista.aproximado.value" placeholder="Buscar por título, ator ou personagem" rotulo="Buscar nos títulos dublados" />

    <div v-if="lista.visiveis.value.length" class="grade-titulos d-grid">
      <RetratoVoz
        v-for="t in lista.visiveis.value"
        :key="t.chave"
        :title="`${t.titulo} · ${vozDe(t)}`"
        formato="poster"
        so-imagem
        :nome="t.titulo"
        :foto="t.poster || ''"
        :selo="seloDe(t)"
        :resumo="vozDe(t)"
        @click="emit('abrir', t)"
      >
        <!-- os rostos dos personagens que ele fez nesta obra, encavalados no canto -->
        <template #sobre><PilhaPersonagens class="pilha-no-poster" :personagens="personagensDoTitulo(t)" /></template>
      </RetratoVoz>
    </div>
    <p v-else class="vazio">Nenhum título encontrado{{ lista.busca.value ? ' para essa busca' : '' }}.</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>

<style scoped>
.pilha-no-poster { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
/* quantos por linha conforme a tela: 6, 5, 4 ou 3 (com 8 os pôsteres ficavam pequenos demais) */
.grade-titulos { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 24px 16px; }
@media (max-width: 1599px) { .grade-titulos { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 1199px) { .grade-titulos { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 899px) { .grade-titulos { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 560px) { .grade-titulos { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 8px; } }
</style>
