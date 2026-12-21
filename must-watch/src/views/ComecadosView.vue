<script setup>
/*
 * Perfil → Começados: tudo o que a pessoa abriu no Stremio ou no Nuvio pelo addon e ainda não marcou como
 * visto (a Início pergunta só 3 por vez: components/TerminouFora.vue). Fica até 3 meses; "Terminei" marca
 * como visto, "Tirar da lista" só tira. Dados e gravações: composables/useComecados.js (a mesma leitura da
 * Início: 1 por sessão). Sem o recurso de conectar apps, a página explica onde ligar.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Carregando from '@/components/Carregando.vue'
import ItemComecado from '@/components/ItemComecado.vue'
import { useComecados } from '@/composables/useComecados'
import { filtrarComecados } from '@/utils/comecadosFora'
import { plural } from '@/utils/numeros'

const { pode, carregando, lista, terminei, tirar } = useComecados()
const filtro = ref('todos')

const filmes = computed(() => filtrarComecados(lista.value, 'filmes').length)
const series = computed(() => filtrarComecados(lista.value, 'series').length)
const opcoes = computed(() => [
  { id: 'todos', rotulo: 'Todos', total: lista.value.length },
  { id: 'filmes', rotulo: 'Filmes', total: filmes.value },
  { id: 'series', rotulo: 'Séries', total: series.value },
])
const itens = computed(() => filtrarComecados(lista.value, filtro.value))
const resumo = computed(() => (lista.value.length
  ? [filmes.value && plural(filmes.value, 'filme', 'filmes'), series.value && plural(series.value, 'série', 'séries')].filter(Boolean).join(' e ')
  : ''))
</script>

<template>
  <TopoPagina titulo="Começados" :resumo="resumo" descricao="O que você abriu no Stremio ou no Nuvio e ainda não marcou como visto. Fica aqui por até 3 meses.">
    <template #voltar><BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" /></template>
  </TopoPagina>

  <EstadoVazio
    v-if="!pode"
    emoji="📺"
    titulo="Conecte o Stremio ou o Nuvio"
    texto="Com o addon do Must Watch, o que você começa a assistir por lá aparece aqui."
  >
    <RouterLink class="btn-principal" :to="{ name: 'ajustes', query: { aba: 'conectar' } }">Conectar</RouterLink>
  </EstadoVazio>

  <Carregando v-else-if="carregando" texto="Buscando o que você começou…" />

  <EstadoVazio v-else-if="!lista.length" emoji="✓" titulo="Nada começado por aqui" texto="O que você abrir no Stremio ou no Nuvio e não terminar aparece nesta lista." />

  <template v-else>
    <BarraFiltros>
      <FiltroStatus v-model="filtro" :opcoes="opcoes" rotulo="Filtrar por tipo" />
    </BarraFiltros>
    <div class="d-grid gap-sx">
      <ItemComecado v-for="item in itens" :key="item.chave" :item="item">
        <button class="btn-principal pequeno" type="button" @click="terminei(item)">Terminei</button>
        <button class="btn-secundario pequeno" type="button" @click="tirar(item)">Tirar da lista</button>
      </ItemComecado>
    </div>
    <EstadoVazio v-if="!itens.length" compacto titulo="Nada neste filtro" texto="Troque o filtro para ver os outros." />
  </template>
</template>
