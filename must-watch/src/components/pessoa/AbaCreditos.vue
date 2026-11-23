<script setup>
/*
 * Os créditos do TMDB (Atuação, Direção, Produção, Roteiro, Ele mesmo, Outros) e a direção e a
 * tradução das dublagens, na tela "Ver tudo" da pessoa (TrabalhosPessoaView): a mesma grade de
 * pôsteres dos Títulos dublados (RetratoVoz.vue; o personagem ou a função vão na dica), com busca,
 * Filmes/Séries e "Carregar mais" (de 48 em 48; com `infinita`, sozinho). Série com episódios ganha
 * "N episódios" embaixo, que abre quais foram. Conteúdo adulto (só em Atuação, quando não liberado
 * nos Ajustes): borrado — o primeiro toque revela, o segundo abre.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref, watch } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import FiltroTipo from '@/components/FiltroTipo.vue'
import RetratoVoz from './RetratoVoz.vue'
import { ehObraBrasileira } from '@/utils/vozOriginal'

const props = defineProps({
  aba: { type: String, required: true },       // atuacao | direcao | producao | roteiro | eleMesmo | outros
  rotulo: { type: String, required: true },
  obras: { type: Array, default: () => [] },   // créditos da aba
  temAdultoOculto: { type: Boolean, default: false },
  infinita: { type: Boolean, default: false }, // rolagem infinita (a tela "Ver tudo" da pessoa)
  // admin, em Atuação: as chaves das obras em que a pessoa já é a voz original (utils/vozOriginal.js);
  // com ele, a obra brasileira com personagem ganha "É voz original" (o TMDB não marcou como voz)
  vozesOriginais: { type: Object, default: null },
  marcandoVoz: { type: String, default: '' }, // a chave sendo cadastrada agora
})
const emit = defineEmits(['episodios', 'voz-original'])
const podeMarcarVoz = (obra) => Boolean(props.vozesOriginais) && props.aba === 'atuacao' && Boolean(obra.personagem) && ehObraBrasileira(obra)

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
  porPagina: 48,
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
// adulto ainda borrado: o toque revela; depois, abre como os outros
function abrir(obra) {
  if (obra.adulto && !revelado(obra.chave)) revelar(obra.chave)
  else ui.abrirDetalhes(obra)
}
// a dica do pôster: o nome, o ano e o personagem (ou a função, ou "Delart · 2011" na ficha)
const dica = (obra) => [obra.titulo, obra.ano, props.aba === 'atuacao' ? obra.personagem : (obra.funcoes?.join(', ') || obra.estudio)]
  .filter(Boolean).join(' · ')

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

    <div v-if="lista.visiveis.value.length" class="grade-trabalhos">
      <div v-for="obra in lista.visiveis.value" :key="obra.chave" class="credito d-grid gap-sx">
        <RetratoVoz
          formato="poster"
          so-imagem
          :title="obra.adulto && !revelado(obra.chave) ? 'Conteúdo explícito: toque para mostrar' : dica(obra)"
          :nome="obra.titulo"
          :resumo="dica(obra)"
          :foto="obra.poster || ''"
          :selo="obra.nota && obra.votos >= 20 ? `★ ${obra.nota.toFixed(1)}` : ''"
          :borrado="Boolean(obra.adulto) && !revelado(obra.chave)"
          @click="abrir(obra)"
        >
          <template #sobre>
            <MarcaDublagem v-if="temDublagemAdmin(obra)" class="marca" />
          </template>
        </RetratoVoz>
        <!-- série: em quais episódios a pessoa aparece -->
        <button
          v-if="obra.tipo === 'serie' && obra.episodios > 0"
          class="episodios radius-pilula"
          type="button"
          :title="`Ver os episódios de ${obra.titulo}`"
          @click="emit('episodios', obra)"
        >{{ obra.episodios }} {{ obra.episodios === 1 ? 'episódio' : 'episódios' }}</button>
        <!-- admin: obra brasileira em que o papel é de voz, mas o TMDB não marcou (TV Colosso) -->
        <template v-if="podeMarcarVoz(obra)">
          <span v-if="vozesOriginais.has(obra.chave)" class="voz-marcada">Voz original ✓</span>
          <button
            v-else
            class="episodios radius-pilula"
            type="button"
            :disabled="marcandoVoz === obra.chave"
            :aria-busy="marcandoVoz === obra.chave"
            :title="`${obra.personagem} em ${obra.titulo} é voz original (boneco, animatrônico, animação)`"
            @click="emit('voz-original', obra)"
          >{{ marcandoVoz === obra.chave ? 'Marcando…' : 'É voz original' }}</button>
        </template>
      </div>
    </div>
    <EstadoVazio v-else compacto><template #texto>Nenhum título encontrado{{ lista.busca.value ? ' para essa busca' : ' para este filtro' }}.</template></EstadoVazio>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>

<style scoped>
.credito { min-width: 0; align-content: start; }
.marca { position: absolute; left: 8px; bottom: 8px; }
.episodios {
  justify-self: start;
  padding: 4px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: var(--texto-min);
  font-weight: 700;
  cursor: pointer;
}
.episodios:hover { border-color: rgba(var(--gold-rgb), 0.5); color: var(--gold); }
.voz-marcada { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; }
</style>
