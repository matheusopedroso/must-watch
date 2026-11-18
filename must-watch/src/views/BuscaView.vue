<script setup>
/*
 * Busca: títulos, dubladores, atores, diretores e termos (gêneros e palavras-chave). O motor
 * (atraso ao digitar, cancelar a anterior, carregar mais) é useBusca; as regras, utils/busca.js;
 * os recentes e as listas de pessoas, components/busca/.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useIntersectionObserver, useMediaQuery } from '@vueuse/core'
import { emAlta } from '@/services/tmdb/descoberta'
import { usePessoasStore } from '@/stores/pessoas'
import { useRecentesStore } from '@/stores/recentes'
import { useBusca } from '@/composables/useBusca'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import ChipDublagem from '@/components/ChipDublagem.vue'
import {
  FILTROS_BUSCA as FILTROS, cartaoAtor, cartaoDiretor, cartaoDublador, filtrarMidias, mesmoTermo,
  mostraGrupo, mostraMidias, nadaEncontrado as nadaNaBusca, pessoasPrimeiro, subtituloDaBusca,
} from '@/utils/busca'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import RecentesBusca from '@/components/busca/RecentesBusca.vue'
import AbertosPorUltimo from '@/components/busca/AbertosPorUltimo.vue'
import PessoasDaBusca from '@/components/busca/PessoasDaBusca.vue'
import RespostaBusca from '@/components/busca/RespostaBusca.vue'
import { useBuscaPorVoz } from '@/composables/useBuscaPorVoz'
import { useSugestaoBusca } from '@/composables/useSugestaoBusca'
import SugestoesBusca from '@/components/busca/SugestoesBusca.vue'

/*
 * Atalhos da dublagem (no início da busca). Ícones como caminhos SVG (traço, 24×24);
 * `curto` é o nome que aparece embaixo do ícone no celular.
 */
const ATALHOS = [
  { rota: 'estudios', titulo: 'Estúdios de dublagem', curto: 'Estúdios', descricao: 'Os estúdios, seus títulos e dubladores', icone: ['M4 20h16', 'M6 20V10l6-5 6 5v10', 'M10 20v-5h4v5'] },
  { rota: 'dubladores', titulo: 'Dubladores', curto: 'Dubladores', descricao: 'As vozes e os títulos que dublaram', icone: ['M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z', 'M5 11a7 7 0 0 0 14 0', 'M12 18v3'] },
  { rota: 'redublagens', titulo: 'Redublagens', curto: 'Redublagens', descricao: 'Títulos com mais de uma dublagem: compare as vozes', icone: ['M4 8h12l-3-3', 'M20 16H8l3 3'] },
  { rota: 'jogo-voz', titulo: 'Jogo da voz', curto: 'Jogo da voz', descricao: 'O desafio do dia e o jogo livre: quem dubla quem?', icone: ['M7 7h10a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-3a4 4 0 0 1 4-4z', 'M8 11v3M6.5 12.5h3', 'M15 12h.01M17.5 13.5h.01'] },
]

const pessoasStore = usePessoasStore()
const recentes = useRecentesStore()

const {
  campo, texto, filtro, estado, consulta,
  filmes, series, pagina, totalPaginas, carregandoMais,
  diretores, atores, dubladores, termos, personagens, resposta,
  termoSelecionado, obrasTermo, carregandoTermo,
  aoDigitar, buscarAgora, refazerBusca, limpar, carregarMais, selecionarTermo,
} = useBusca()

/* busca por voz (composables/useBuscaPorVoz.js): o texto aparece enquanto a pessoa fala e busca no fim */
const { disponivel: vozDisponivel, ouvindo, alternar: alternarVoz } = useBuscaPorVoz({
  aoOuvir: (fala, final) => {
    if (final) refazerBusca(fala)
    else texto.value = fala
  },
})

/*
 * ?q=texto (o "Compartilhar → Must Watch" ou um link direto): busca na hora e tira o q da URL —
 * a busca segue a partir dali pelo campo, como qualquer outra.
 */
const route = useRoute()
const router = useRouter()
watch(() => route.query.q, (q) => {
  if (typeof q !== 'string' || !q.trim()) return
  refazerBusca(q.trim().slice(0, 100))
  const { q: _, ...resto } = route.query
  router.replace({ query: resto })
}, { immediate: true })

/* ── recentes: abrem com o campo em foco e vazio ────────────────────────────── */

const campoComFoco = ref(false)
const mostrarRecentes = computed(() => campoComFoco.value && !texto.value.trim()
  && (recentes.buscas.length > 0 || recentes.titulos.length > 0))
function refazer(termo) {
  campoComFoco.value = false
  refazerBusca(termo)
}

/* ── o que aparece com o filtro escolhido ───────────────────────────────────── */

// "Com dublagem" (?dublagem=1): filtra na tela os títulos que já vieram (pessoas e termos não mudam)
const dublagem = reactive(useFiltroDublagem())
const visiveis = (lista) => dublagem.filtrar(filtrarMidias(lista, filtro.value))

const mostrar = (grupo) => mostraGrupo(filtro.value, grupo)
const filmesVisiveis = computed(() => visiveis(filmes.value))
const seriesVisiveis = computed(() => visiveis(series.value))
const obrasTermoVisiveis = computed(() => visiveis(obrasTermo.value))
const contagens = computed(() => ({
  filme: filmesVisiveis.value.length,
  serie: seriesVisiveis.value.length,
  dublador: dubladores.value.length,
  personagem: personagens.value.length,
  ator: atores.value.length,
  diretor: diretores.value.length,
  termo: termos.value.length,
}))
/*
 * A barra da busca só ganha fundo quando fica presa embaixo do menu (rolando): parada no topo,
 * o fundo escuro cortava a luz do topo da página numa faixa. Quem avisa é um marcador de 1 px
 * logo antes dela: saiu da tela, a barra está presa.
 */
const marcadorBarra = ref(null)
const barraPresa = ref(false)
useIntersectionObserver(marcadorBarra, ([e]) => { barraPresa.value = !e?.isIntersecting }, { rootMargin: '-96px 0px 0px 0px' })

const subtitulo = computed(() => subtituloDaBusca(estado.value, contagens.value))
// a pergunta entendida ("filmes com a voz do Briggs"): aparece em Tudo, Filmes, Séries e Dubladores
const mostrarResposta = computed(() => Boolean(resposta.value) && ['todos', 'filme', 'serie', 'dublador'].includes(filtro.value))
const midiasDaResposta = computed(() => filtrarMidias(resposta.value?.midias || [], filtro.value))
const nadaEncontrado = computed(() => !mostrarResposta.value && nadaNaBusca(estado.value, filtro.value, contagens.value))
/*
 * "Você quis dizer…?" (erro de digitação ou de fala): a busca não achou título nem pessoa (com
 * pessoa, o texto era um nome, e os nomes já perdoam erro). Os termos não contam: o TMDB acha uma
 * palavra-chave parecida ("interstellar") e nenhum título.
 */
const semTitulos = computed(() => !['inicio', 'buscando', 'erro'].includes(estado.value) && !mostrarResposta.value
  && !filmes.value.length && !series.value.length
  && !dubladores.value.length && !personagens.value.length && !atores.value.length && !diretores.value.length)
const sugestoes = useSugestaoBusca(consulta, semTitulos)

// a foto do dublador: o complemento local prevalece (useBusca já pediu o lote)
const cartoesDubladores = computed(() => dubladores.value.map((d) => cartaoDublador(d, pessoasStore.fotoFinal(d.id, d.foto))))
const cartoesAtores = computed(() => atores.value.map(cartaoAtor))
const cartoesDiretores = computed(() => diretores.value.map(cartaoDiretor))
// as pessoas da busca (components/busca/PessoasDaBusca.vue) e se elas sobem acima dos títulos
const pessoasDaBusca = computed(() => ({
  mostrar, personagens: personagens.value, dubladores: cartoesDubladores.value, atores: cartoesAtores.value, diretores: cartoesDiretores.value,
}))
const pessoasAntes = computed(() => pessoasPrimeiro(texto.value, {
  pessoas: [...personagens.value.map((p) => p.personagem), ...dubladores.value, ...atores.value, ...diretores.value].map((p) => p?.nome ?? p),
  titulos: [...filmesVisiveis.value, ...seriesVisiveis.value].map((m) => m.titulo),
}))

/* ── início: em alta esta semana ────────────────────────────────────────────── */

const emAltaLista = ref([])
const carregandoEmAlta = ref(false)
const emAltaVisiveis = computed(() => visiveis(emAltaLista.value).slice(0, 12))
async function carregarEmAlta() {
  if (emAltaLista.value.length || carregandoEmAlta.value) return
  carregandoEmAlta.value = true
  try {
    emAltaLista.value = await emAlta('todos')
  } catch {
    /* sem "em alta": a tela mostra só o campo */
  } finally {
    carregandoEmAlta.value = false
  }
}

// o campo não ganha foco ao abrir (no celular o teclado cobria a tela): só no 2º toque na aba
// Buscar (TabBar.vue) ou no atalho "/" (App.vue) — utils/focarBusca.js
onMounted(carregarEmAlta)

// exemplos tocáveis no começo da busca: um personagem, um dublador e um estúdio
const EXEMPLOS_BUSCA = ['quem dubla o Goku?', 'Guilherme Briggs', 'dublado pela Delart']

// o texto de exemplo do campo: no celular, o curto (o longo era cortado no meio do "Goku")
const celular = useMediaQuery('(max-width: 560px)')
const exemplo = computed(() => {
  if (ouvindo.value) return 'Ouvindo… pode falar'
  return celular.value ? 'Filme, dublador ou personagem' : 'Filme, dublador ou “quem dubla o Goku?”'
})
</script>

<template>
  <TopoPagina titulo="Buscar" :resumo="subtitulo" />

  <!-- a busca grande (fica presa embaixo do menu ao rolar) e os filtros, na largura do conteúdo -->
  <div ref="marcadorBarra" class="marcador-barra" aria-hidden="true"></div>
  <div class="barra" :class="{ presa: barraPresa }">
    <form class="campo-wrap" role="search" @submit.prevent="buscarAgora">
      <IconeApp nome="lupa" />
      <input
        id="campo-busca"
        ref="campo"
        v-model="texto"
        class="campo"
        type="search"
        :placeholder="exemplo"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        aria-label="Buscar filme, série, personagem, dublador, ator, diretor ou palavra-chave"
        @input="aoDigitar"
        @focus="campoComFoco = true"
        @blur="campoComFoco = false"
      />
      <button v-if="texto && !ouvindo" type="button" class="limpar alvo-toque" aria-label="Limpar busca" @click="limpar">
        ×
      </button>
      <button
        v-else-if="vozDisponivel"
        type="button"
        class="voz alvo-toque grid-center"
        :class="{ ouvindo }"
        :aria-label="ouvindo ? 'Parar de ouvir' : 'Buscar por voz'"
        :aria-pressed="ouvindo"
        @click="alternarVoz"
      >
        <IconeApp nome="microfone" />
      </button>

      <!-- recentes: lista que abre abaixo do campo (com foco e campo vazio) -->
      <RecentesBusca v-if="mostrarRecentes" @refazer="refazer" />
    </form>
    <div class="filtros" role="group" aria-label="O que buscar">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip claro"
        :class="{ ativo: filtro === f.id }"
        type="button"
        :aria-pressed="filtro === f.id"
        @click="filtro = f.id"
      >
        {{ f.rotulo }}
      </button>
      <!-- só faz sentido onde há títulos (Tudo, Filmes, Séries e Termos) -->
      <ChipDublagem v-if="mostraMidias(filtro) || filtro === 'termo'" v-model="dublagem.ativo" :carregando="dublagem.esperando" />
    </div>
  </div>

  <template v-if="estado === 'inicio'">
    <!-- o que dá para perguntar: a dublagem primeiro (utils/busca.js entende as três formas) -->
    <div class="exemplos-busca d-flex flex-wrap align-center gap-sx" role="group" aria-label="Exemplos de busca">
      <span class="txt-color-muted">Experimente:</span>
      <button v-for="e in EXEMPLOS_BUSCA" :key="e" type="button" class="chip claro" @click="refazer(e)">{{ e }}</button>
    </div>
    <!-- no celular viram 4 ícones com o nome curto embaixo; do tablet para cima, cartões com a descrição -->
    <nav class="atalhos" aria-label="Atalhos da dublagem">
      <RouterLink v-for="a in ATALHOS" :key="a.rota" class="atalho" :to="{ name: a.rota }" :aria-label="a.titulo">
        <span class="atalho-icone" aria-hidden="true">
          <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path v-for="(d, i) in a.icone" :key="i" :d="d" /></svg>
        </span>
        <span class="atalho-texto">
          <strong><span class="nome-longo">{{ a.titulo }}</span><span class="nome-curto">{{ a.curto }}</span></strong>
          <small>{{ a.descricao }}</small>
        </span>
        <IconeApp nome="seta-direita" class="atalho-seta" />
      </RouterLink>
    </nav>
    <!-- o que você abriu por último (títulos e pessoas), para voltar sem digitar -->
    <AbertosPorUltimo />
    <h2 class="busca-secao">Em alta esta semana</h2>
    <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="emAltaVisiveis" :esqueletos="carregandoEmAlta ? 6 : 0" />
  </template>

  <GradeMidias v-else-if="estado === 'buscando'" densidade-fixa="padrao" :esqueletos="6" />

  <ErroCarregar v-else-if="estado === 'erro'" o-que="a busca" sem-voltar @tentar="buscarAgora" />

  <EstadoVazio
    v-else-if="nadaEncontrado"
    titulo="Nada encontrado"
    texto="Confira a grafia ou tente pelo título original, nome de ator/diretor ou um termo.">
    <SugestoesBusca :sugestoes="sugestoes" @escolher="refazerBusca" />
  </EstadoVazio>

  <template v-else>
    <!-- a pergunta entendida ("filmes com a voz do Briggs", "dublado pela Delart"): a resposta no topo -->
    <RespostaBusca v-if="mostrarResposta" :resposta="resposta" :midias="midiasDaResposta" />

    <!-- filmes e séries no topo; as pessoas logo depois, ou antes quando a busca é o nome de alguém
         e de nenhum título ("Wendel Bezerra", "Goku"): utils/busca.js → pessoasPrimeiro -->
    <PessoasDaBusca v-if="pessoasAntes" v-bind="pessoasDaBusca" />

    <!-- o "Com dublagem" esperando o índice: os cartões em branco, em vez dos títulos sumirem -->
    <GradeMidias v-if="mostraMidias(filtro) && dublagem.esperando" densidade-fixa="padrao" :esqueletos="6" />

    <section v-if="mostrar('filme') && filmesVisiveis.length" class="busca-grupo">
      <h2 class="busca-secao">Filmes</h2>
      <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="filmesVisiveis" />
    </section>

    <section v-if="mostrar('serie') && seriesVisiveis.length" class="busca-grupo">
      <h2 class="busca-secao">Séries</h2>
      <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="seriesVisiveis" />
    </section>

    <PessoasDaBusca v-if="!pessoasAntes" v-bind="pessoasDaBusca" />

    <section v-if="mostrar('termo') && termos.length" class="busca-grupo">
      <h2 class="busca-secao">Termos</h2>
      <div class="termos-lista">
        <button
          v-for="termo in termos"
          :key="`${termo.tipo}-${termo.id}`"
          class="termo-chip"
          :class="{ selecionada: mesmoTermo(termoSelecionado, termo) }"
          type="button"
          @click="selecionarTermo(termo)"
        >
          <span>{{ termo.nome }}</span>
          <small>{{ termo.tipo === 'genero' ? 'gênero' : 'palavra-chave' }}</small>
        </button>
      </div>
    </section>

    <section v-if="mostrar('termo') && termoSelecionado" class="busca-grupo">
      <h2 class="busca-secao">Títulos de {{ termoSelecionado.nome }}</h2>
      <GradeMidias v-if="!carregandoTermo && obrasTermoVisiveis.length" formato-fixo="poster" densidade-fixa="padrao" :midias="obrasTermoVisiveis" />
      <GradeMidias v-else-if="carregandoTermo" densidade-fixa="padrao" :esqueletos="6" />
      <EstadoVazio v-else compacto texto="Nenhum título desse tipo para este termo." />
    </section>

    <section
      v-if="mostraMidias(filtro) && !mostrarResposta && !dublagem.esperando && !filmesVisiveis.length && !seriesVisiveis.length"
      class="aviso-filtro"
    >
      <p>{{ dublagem.ativo ? 'Nenhum título desta busca tem dublagem cadastrada no app.' : 'Não há filmes ou séries para o filtro selecionado.' }}</p>
      <SugestoesBusca :sugestoes="sugestoes" @escolher="refazerBusca" />
    </section>

    <!-- rolagem infinita: a próxima página vem sozinha perto do fim (o botão fica para o teclado) -->
    <div v-if="mostraMidias(filtro) && pagina < totalPaginas" class="mais">
      <BotaoCarregarMais automatico :carregando="carregandoMais" @carregar="carregarMais" />
    </div>
  </template>
</template>

<style scoped>
.barra {
  position: sticky;
  top: var(--nav-stack-offset);
  z-index: 40;
  /* de ponta a ponta (o fundo cobre o que rola por baixo), com o miolo na largura do conteúdo */
  margin-bottom: 16px;
  padding: 8px max(var(--margem-lateral), calc((100% - var(--largura-conteudo)) / 2)) 16px;
  transition: top 220ms ease, background 220ms ease;
}
/* presa ao rolar: o fundo cobre o que passa por baixo (parada no topo, fica transparente) */
.barra.presa { background: linear-gradient(to bottom, var(--ink) 75%, rgba(var(--ink-rgb), 0)); }
.marcador-barra { height: 1px; }
.campo-wrap {
  position: relative;
}
.campo-wrap svg {
  position: absolute;
  left: 17px;
  top: 50%;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  stroke: var(--muted);
  pointer-events: none;
}
.campo {
  width: 100%;
  background: rgba(var(--cream-rgb), 0.06);
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  border-radius: var(--raio-pilula);
  padding: 16px 48px;
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}
.campo::placeholder {
  color: var(--muted); /* contraste 4,5:1 no fundo do campo (o tom antigo dava 3,4) */
  opacity: 1;
}
.campo::-webkit-search-cancel-button {
  display: none;
}
.limpar {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 0;
  background: rgba(var(--cream-rgb), 0.1);
  color: var(--cream);
  font-size: 1.125rem;
  line-height: 1;
  cursor: pointer;
}
/* o microfone (busca por voz), no lugar do "×" com o campo vazio; ouvindo, pulsa na cor de destaque */
.voz {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--muted);
  cursor: pointer;
  transition: color 0.15s, background 0.15s;
}
.campo-wrap .voz svg { position: static; transform: none; width: 18px; height: 18px; stroke: currentColor; }
.voz:hover { color: var(--cream); }
.voz.ouvindo { background: var(--gold); color: var(--sobre-destaque); animation: voz-pulso 1.2s ease-in-out infinite; }
@keyframes voz-pulso {
  50% { box-shadow: 0 0 0 8px rgba(var(--gold-rgb), 0.18); }
}
@media (prefers-reduced-motion: reduce) {
  .voz.ouvindo { animation: none; }
}
/* os chips numa linha só em qualquer largura (entre o celular e o PC, o "Com dublagem" e o
   "Termos" caíam para a 2ª linha): o que não cabe rola de lado, até a borda da tela */
.filtros {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin: 16px calc(-1 * var(--margem-lateral)) 0;
  padding: 0 var(--margem-lateral) 4px;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-padding-inline: var(--margem-lateral);
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.filtros::-webkit-scrollbar { display: none; }
.filtros > * { flex: 0 0 auto; }
/* os exemplos e os atalhos ficam fora do topo: a mesma largura do conteúdo, alinhados com o campo */
.exemplos-busca, .atalhos { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); }
.exemplos-busca { margin: 16px auto; font-size: 0.8125rem; }
.atalhos {
  /* os 4 numa linha no computador (2 × 2 no tablet) */
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px;
  margin: 8px auto 40px;
}
@media (max-width: 1100px) { .atalhos { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.atalho {
  display: flex; align-items: center; gap: 16px; min-width: 0;
  padding: 16px 16px; border-radius: var(--raio); text-decoration: none; color: var(--cream);
  background: linear-gradient(90deg, rgba(var(--gold-rgb), 0.1), rgba(var(--gold-rgb), 0.02));
  border: 1px solid rgba(var(--gold-rgb), 0.24);
}
.atalho:hover, .atalho:focus-visible { border-color: rgba(var(--gold-rgb), 0.6); outline: none; }
.atalho-icone { width: 40px; height: 40px; flex: 0 0 auto; display: grid; place-items: center; border-radius: var(--raio-sx); background: rgba(var(--gold-rgb), 0.14); }
.atalho-icone svg, .atalho-seta { width: 18px; height: 18px; stroke: var(--gold); stroke-width: 1.8; }
.atalho-texto { flex: 1; min-width: 0; display: grid; gap: 4px; }
.atalho-texto strong { font-family: var(--ui); font-size: 0.875rem; }
.atalho-texto small { color: var(--muted); font-size: 0.75rem; }
.nome-curto { display: none; }
/* celular: 4 ícones lado a lado, com o nome curto embaixo (os cartões ocupavam a tela inteira) */
@media (max-width: 599px) {
  .atalhos { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 16px; }
  .atalho { flex-direction: column; justify-content: flex-start; gap: 8px; padding: 8px 4px; text-align: center; background: none; border: 0; }
  .atalho-icone { width: 56px; height: 56px; border-radius: var(--raio); border: 1px solid rgba(var(--gold-rgb), 0.24); background: rgba(var(--gold-rgb), 0.12); }
  .atalho:hover .atalho-icone, .atalho:focus-visible .atalho-icone { border-color: rgba(var(--gold-rgb), 0.6); }
  .atalho-icone svg { width: 24px; height: 24px; }
  .atalho-texto { flex: 0 0 auto; width: 100%; }
  .atalho-texto strong { font-size: var(--texto-min); font-weight: 600; line-height: 1.2; color: rgba(var(--cream-rgb), 0.86); }
  .atalho-texto small, .atalho-seta, .nome-longo { display: none; }
  .nome-curto { display: inline; }
}
.termos-lista {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.termo-chip:hover,
.termo-chip.selecionada {
  border-color: rgba(var(--selecao-rgb), 0.55);
  background: rgba(var(--selecao-rgb), 0.08);
}
.termo-chip small {
  font-size: var(--texto-min);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.termo-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  border-radius: var(--raio-sx);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
}
.termo-chip > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aviso-filtro {
  text-align: center;
  font-size: 0.75rem;
  color: var(--muted);
  margin: 0 24px;
}
/* fora dos containers da página: na mesma largura deles, senão encostava na borda esquerda */
.mais {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 8px auto 0;
}
@media (max-width: 560px) {
  .termos-lista {
    grid-template-columns: 1fr;
  }
}
</style>
