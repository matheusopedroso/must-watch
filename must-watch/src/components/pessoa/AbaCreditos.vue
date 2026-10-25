<script setup>
/*
 * Abas de créditos do TMDB (Atuação, Direção, Produção, Roteiro, Ele mesmo, Outros):
 * todas têm o mesmo formato. Busca, filtro Filmes/Séries, "Carregar mais" e o
 * conteúdo adulto borrado (só em Atuação, quando não liberado nos Ajustes).
 */
import { computed, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import FiltroTipo from '@/components/FiltroTipo.vue'

const props = defineProps({
  aba: { type: String, required: true },       // atuacao | direcao | producao | roteiro | eleMesmo | outros
  rotulo: { type: String, required: true },
  obras: { type: Array, default: () => [] },   // créditos da aba
  temAdultoOculto: { type: Boolean, default: false },
  infinita: { type: Boolean, default: false }, // rolagem infinita (a tela "Ver tudo" da pessoa)
})
const emit = defineEmits(['episodios'])

const config = useConfigStore()
const ui = useUiStore()

// adulto só filtra em Atuação; nas outras abas mostra tudo
const visiveisNaAba = computed(() => (config.mostrarConteudoAdulto || props.aba !== 'atuacao'
  ? props.obras
  : props.obras.filter((o) => !o.adulto)))

const filtro = ref('todos')
const lista = useListaPesquisavel(visiveisNaAba, {
  textoDe: (o) => [o.titulo, o.tituloOriginal, o.personagem, o.ano, o.genero, ...(o.funcoes || [])],
  filtro: (o) => filtro.value === 'todos' || o.tipo === filtro.value,
  porPagina: 12,
})
watch(filtro, () => lista.voltarAoInicio())
watch(() => props.aba, () => {
  filtro.value = 'todos'
  lista.voltarAoInicio()
})
const filtroUtil = computed(() => visiveisNaAba.value.some((o) => o.tipo === 'filme') && visiveisNaAba.value.some((o) => o.tipo === 'serie'))

/* pôster adulto: borrado até tocar no olho; volta a borrar ao tirar o mouse */
const revelados = ref(new Set())
const revelado = (chave) => revelados.value.has(String(chave))
function revelar(chave) { revelados.value = new Set([...revelados.value, String(chave)]) }
function ocultar(chave) {
  const novos = new Set(revelados.value)
  novos.delete(String(chave))
  revelados.value = novos
}

const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel :rotulo="rotulo" :total="lista.filtrados.value.length" singular="título" plural="títulos">
      <FiltroTipo v-if="filtroUtil" v-model="filtro" />
    </CabecalhoPainel>

    <BuscaLista
      v-model="lista.busca.value" :aproximado="lista.aproximado.value"
      :placeholder="aba === 'eleMesmo' ? 'Buscar por título ou ano' : 'Buscar por título, função, personagem ou ano'"
      :rotulo="`Buscar em ${rotulo.toLowerCase()}`"
    />

    <div v-if="!config.mostrarConteudoAdulto && aba === 'atuacao' && temAdultoOculto" class="aviso-conteudo-adulto">
      <span>Conteúdo adulto ocultado</span>
      <button type="button" class="link-conteudo-adulto" @click="config.mostrarConteudoAdulto = true">Permitir em Ajustes</button>
    </div>

    <div v-if="lista.visiveis.value.length" class="lista-filmografia">
      <article
        v-for="obra in lista.visiveis.value"
        :key="obra.chave"
        class="item-filmografia lista-longa-item"
        style="--altura-estimada: 150px"
        role="button"
        tabindex="0"
        @click="ui.abrirDetalhes(obra)"
        @keydown.enter.prevent="ui.abrirDetalhes(obra)"
        @keydown.space.prevent="ui.abrirDetalhes(obra)"
      >
        <div class="item-poster-wrap" :class="{ 'item-poster-adulto-wrap': obra.adulto }" @mouseleave="obra.adulto && ocultar(obra.chave)">
          <img v-surgir
            v-if="obra.poster"
            class="item-poster"
            :class="{ 'poster-adulto': obra.adulto && !revelado(obra.chave) }"
            :src="imagem(obra.poster, 'm')"
            :alt="`Pôster de ${obra.titulo}`"
            loading="lazy"
          />
          <div v-else class="item-poster vazio">sem pôster</div>
          <button
            v-if="obra.adulto && !revelado(obra.chave)"
            class="adulto-revelar"
            type="button"
            aria-label="Mostrar conteúdo explícito"
            title="Mostrar conteúdo explícito"
            @click.stop="revelar(obra.chave)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>
          </button>
        </div>

        <div class="item-info">
          <div class="item-titulo-linha">
            <h3>{{ obra.titulo }}</h3>
            <button
              v-if="obra.tipo === 'serie' && obra.episodios > 0"
              class="item-episodios item-episodios-botao"
              type="button"
              :title="`Ver os episódios de ${obra.titulo}`"
              @click.stop="emit('episodios', obra)"
              @keydown.enter.stop
              @keydown.space.stop
            >
              {{ obra.episodios }} {{ obra.episodios === 1 ? 'episódio' : 'episódios' }}
            </button>
            <MarcaDublagem v-if="temDublagemAdmin(obra)" />
          </div>
          <div class="item-sub">
            <span v-if="obra.ano">{{ obra.ano }}</span>
            <span>{{ obra.tipo === 'serie' ? 'Série' : 'Filme' }}</span>
            <span v-if="obra.nota && obra.votos >= 20" class="item-nota">★ {{ obra.nota.toFixed(1) }}</span>
          </div>
          <p v-if="aba === 'atuacao' && obra.personagem" class="item-genero">{{ obra.personagem }}</p>
          <p v-else-if="obra.funcoes?.length" class="item-genero">{{ obra.funcoes.join(' · ') }}</p>
          <p v-if="obra.sinopse" class="item-sinopse">{{ obra.sinopse }}</p>
        </div>

        <div class="item-seta" aria-hidden="true">›</div>
      </article>
    </div>
    <p v-else class="vazio">Nenhum título encontrado{{ lista.busca.value ? ' para essa busca' : ' para este filtro' }}.</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>
