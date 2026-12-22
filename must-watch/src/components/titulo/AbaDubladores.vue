<script setup>
/*
 * Aba Dubladores do título (22/12/2026): o lugar da dublagem na página. Cada dublador uma vez, em cartões em pé com a
 * fotinha do ator (titulo/ElencoPorDublador.vue → CartaoDubladorRetrato.vue), na ordem do elenco; o filtro de estúdio
 * (composables/useEstudiosDaObra.js, o mesmo do Elenco) e, embaixo, as vozes adicionais (titulo/VozesAdicionais.vue).
 * Antes, "Por dublador" e "Vozes adicionais" eram sub-abas do Elenco: o Elenco ficou só com os atores.
 * Sem leitura: o elenco e a dublagem que a página já carregou.
 */
import { computed, defineAsyncComponent } from 'vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import IconeApp from '@/components/IconeApp.vue'
import ElencoPorDublador from '@/components/titulo/ElencoPorDublador.vue'
import { useElencoDoTitulo } from '@/composables/useElencoDoTitulo'
import { useEstudiosDaObra } from '@/composables/useEstudiosDaObra'
import { elencoPorDublador } from '@/utils/elencoPorDublador'
import { plural } from '@/utils/numeros'

// só baixa quando a obra tem vozes adicionais
const VozesAdicionais = defineAsyncComponent(() => import('@/components/titulo/VozesAdicionais.vue'))

const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
})

const { todoPrincipal, todoSecundario, dubladoresDe } = useElencoDoTitulo(() => props.midia)
const todos = computed(() => [...todoPrincipal.value, ...todoSecundario.value])
const { estudio, opcoesEstudio, dubladoresVistos, vozesDoEstudio } = useEstudiosDaObra(() => props.midia, todos, dubladoresDe)
// cada dublador uma vez, com os personagens dele, na ordem do elenco (quem dubla o protagonista primeiro)
const grupos = computed(() => elencoPorDublador(todos.value, dubladoresVistos, { ordem: 'elenco' }))
const totalVozes = computed(() => vozesDoEstudio.value.length)
</script>

<template>
  <section class="aba-dubladores">
    <div class="cabecalho d-flex flex-wrap align-center justify-between gap-sx m-b-default">
      <h2 class="m-0">{{ plural(grupos.length + totalVozes, 'voz', 'vozes') }}</h2>
    </div>

    <!-- dublagem de mais de um estúdio: o mesmo filtro do Elenco (Todos · Megassom · Double Sound) -->
    <div v-if="opcoesEstudio.length" class="filtro-estudio chips-rolagem esquerda m-b-default">
      <span class="rotulo-caps txt-color-muted d-inline-flex align-center gap-sx"><IconeApp nome="microfone" class="filtro-estudio-icone" /> Estúdio</span>
      <i class="divisor-filtros" aria-hidden="true" />
      <FiltroStatus v-model="estudio" :opcoes="opcoesEstudio" rotulo="Estúdio da dublagem" />
    </div>

    <ElencoPorDublador v-if="grupos.length" :grupos="grupos" :titulo="midia.titulo" />

    <template v-if="totalVozes">
      <h3 class="rotulo-caps txt-color-muted m-t-lg m-b-default">Vozes adicionais · {{ totalVozes }}</h3>
      <VozesAdicionais :chave="midia.chave" :obra="midia" :eh-admin="ehAdmin" :estudio="estudio" />
    </template>

    <EstadoVazio v-if="!grupos.length && !totalVozes" compacto texto="Ainda não há dubladores cadastrados para este título." />
  </section>
</template>
