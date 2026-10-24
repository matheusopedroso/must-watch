<script setup>
/*
 * Busca: títulos, dubladores, atores, diretores e termos (gêneros e palavras-chave). O motor
 * (atraso ao digitar, cancelar a anterior, carregar mais) é useBusca; as regras, utils/busca.js;
 * os recentes e as listas de pessoas, components/busca/.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { emAlta } from '@/services/tmdb/descoberta'
import { usePessoasStore } from '@/stores/pessoas'
import { useRecentesStore } from '@/stores/recentes'
import { useBusca } from '@/composables/useBusca'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import ChipDublagem from '@/components/ChipDublagem.vue'
import {
  FILTROS_BUSCA as FILTROS, cartaoAtor, cartaoDiretor, cartaoDublador, filtrarMidias, mesmoTermo,
  mostraGrupo, mostraMidias, nadaEncontrado as nadaNaBusca, subtituloDaBusca,
} from '@/utils/busca'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import RecentesBusca from '@/components/busca/RecentesBusca.vue'
import PessoasEncontradas from '@/components/busca/PessoasEncontradas.vue'
import PersonagensEncontrados from '@/components/busca/PersonagensEncontrados.vue'
import RespostaBusca from '@/components/busca/RespostaBusca.vue'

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
  campo, texto, filtro, estado,
  filmes, series, pagina, totalPaginas, carregandoMais,
  diretores, atores, dubladores, termos, personagens, resposta,
  termoSelecionado, obrasTermo, carregandoTermo,
  aoDigitar, buscarAgora, refazerBusca, limpar, carregarMais, selecionarTermo,
} = useBusca()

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
const subtitulo = computed(() => subtituloDaBusca(estado.value, contagens.value))
// a pergunta entendida ("filmes com a voz do Briggs"): aparece em Tudo, Filmes, Séries e Dubladores
const mostrarResposta = computed(() => Boolean(resposta.value) && ['todos', 'filme', 'serie', 'dublador'].includes(filtro.value))
const midiasDaResposta = computed(() => filtrarMidias(resposta.value?.midias || [], filtro.value))
const nadaEncontrado = computed(() => !mostrarResposta.value && nadaNaBusca(estado.value, filtro.value, contagens.value))

// a foto do dublador: o complemento local prevalece (useBusca já pediu o lote)
const cartoesDubladores = computed(() => dubladores.value.map((d) => cartaoDublador(d, pessoasStore.fotoFinal(d.id, d.foto))))
const cartoesAtores = computed(() => atores.value.map(cartaoAtor))
const cartoesDiretores = computed(() => diretores.value.map(cartaoDiretor))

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
</script>

<template>
  <CabecalhoTela titulo="Buscar" :subtitulo="subtitulo" />

  <div class="barra">
    <form class="campo-wrap" role="search" @submit.prevent="buscarAgora">
      <IconeApp nome="lupa" />
      <input
        id="campo-busca"
        ref="campo"
        v-model="texto"
        class="campo"
        type="search"
        placeholder="Filme, dublador ou “quem dubla o Goku?”"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        aria-label="Buscar filme, série, personagem, dublador, ator, diretor ou palavra-chave"
        @input="aoDigitar"
        @focus="campoComFoco = true"
        @blur="campoComFoco = false"
      />
      <button v-if="texto" type="button" class="limpar alvo-toque" aria-label="Limpar busca" @click="limpar">
        ×
      </button>

      <!-- recentes: lista que abre abaixo do campo (com foco e campo vazio) -->
      <RecentesBusca v-if="mostrarRecentes" @refazer="refazer" />
    </form>
    <div class="filtros">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip"
        :class="{ ativo: filtro === f.id }"
        @click="filtro = f.id"
      >
        {{ f.rotulo }}
      </button>
      <!-- só faz sentido onde há títulos (Tudo, Filmes, Séries e Termos) -->
      <ChipDublagem v-if="mostraMidias(filtro) || filtro === 'termo'" v-model="dublagem.ativo" />
    </div>
  </div>

  <template v-if="estado === 'inicio'">
    <!-- no celular viram 4 ícones com o nome curto embaixo; do tablet para cima, cartões com a descrição -->
    <nav class="atalhos" aria-label="Atalhos da dublagem">
      <RouterLink v-for="a in ATALHOS" :key="a.rota" class="atalho" :to="{ name: a.rota }" :aria-label="a.titulo">
        <span class="atalho-icone" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path v-for="(d, i) in a.icone" :key="i" :d="d" /></svg>
        </span>
        <span class="atalho-texto">
          <strong><span class="nome-longo">{{ a.titulo }}</span><span class="nome-curto">{{ a.curto }}</span></strong>
          <small>{{ a.descricao }}</small>
        </span>
        <IconeApp nome="seta-direita" class="atalho-seta" />
      </RouterLink>
    </nav>
    <p class="secao">Em alta esta semana</p>
    <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="emAltaVisiveis" :esqueletos="carregandoEmAlta ? 4 : 0" />
  </template>

  <GradeMidias v-else-if="estado === 'buscando'" densidade-fixa="padrao" :esqueletos="4" />

  <EstadoVazio v-else-if="estado === 'erro'" titulo="Não deu para buscar" texto="Verifique sua conexão e tente de novo." />

  <EstadoVazio
    v-else-if="nadaEncontrado"
    titulo="Nada encontrado"
    texto="Confira a grafia ou tente pelo título original, nome de ator/diretor ou um termo." />

  <template v-else>
    <!-- a pergunta entendida ("filmes com a voz do Briggs", "dublado pela Delart"): a resposta no topo -->
    <RespostaBusca v-if="mostrarResposta" :resposta="resposta" :midias="midiasDaResposta" />

    <!-- pessoas primeiro: são faixas baixas (uma linha de cartões) e, buscando um nome, é o que se quer;
         buscando um título, quase sempre vêm vazias e nem aparecem -->
    <!-- "quem dubla o Goku?": o personagem, a obra e as vozes (abre o título no Elenco) -->
    <section v-if="mostrar('personagem') && personagens.length" class="entidades">
      <p class="secao">Personagens</p>
      <PersonagensEncontrados :itens="personagens" />
    </section>

    <!-- dubladores brasileiros: abre a página com todos os trabalhos de dublagem -->
    <section v-if="mostrar('dublador') && dubladores.length" class="entidades">
      <p class="secao">Dubladores</p>
      <PessoasEncontradas :itens="cartoesDubladores" rotulo="Dubladores" />
    </section>

    <section v-if="mostrar('ator') && atores.length" class="entidades">
      <p class="secao">Atores</p>
      <PessoasEncontradas :itens="cartoesAtores" rotulo="Atores" />
    </section>

    <section v-if="mostrar('diretor') && diretores.length" class="entidades">
      <p class="secao">Diretores</p>
      <PessoasEncontradas :itens="cartoesDiretores" rotulo="Diretores" />
    </section>

    <section v-if="mostrar('filme') && filmesVisiveis.length" class="resultado-grupo">
      <p class="secao">Filmes</p>
      <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="filmesVisiveis" />
    </section>

    <section v-if="mostrar('serie') && seriesVisiveis.length" class="resultado-grupo">
      <p class="secao">Séries</p>
      <GradeMidias formato-fixo="poster" densidade-fixa="padrao" :midias="seriesVisiveis" />
    </section>

    <section v-if="mostrar('termo') && termos.length" class="entidades">
      <p class="secao">Termos</p>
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

    <section v-if="mostrar('termo') && termoSelecionado" class="resultado-especial">
      <p class="secao">Títulos de {{ termoSelecionado.nome }}</p>
      <GradeMidias v-if="!carregandoTermo && obrasTermoVisiveis.length" formato-fixo="poster" densidade-fixa="padrao" :midias="obrasTermoVisiveis" />
      <GradeMidias v-else-if="carregandoTermo" densidade-fixa="padrao" :esqueletos="4" />
      <p v-else class="aviso-filtro">Nenhum título desse tipo para este termo.</p>
    </section>

    <section
      v-if="mostraMidias(filtro) && !mostrarResposta && !dublagem.esperando && !filmesVisiveis.length && !seriesVisiveis.length"
      class="aviso-filtro"
    >
      <p>{{ dublagem.ativo ? 'Nenhum título desta busca tem dublagem cadastrada no app.' : 'Não há filmes ou séries para o filtro selecionado.' }}</p>
    </section>

    <div v-if="mostraMidias(filtro) && pagina < totalPaginas" class="mais">
      <button class="btn contorno radius-md smaller" :disabled="carregandoMais" @click="carregarMais">
        {{ carregandoMais ? 'Carregando…' : 'Carregar mais' }}
      </button>
    </div>
  </template>
</template>

<style scoped>
.barra {
  position: sticky;
  top: var(--nav-stack-offset);
  z-index: 40;
  padding: 8px 16px 16px;
  background: linear-gradient(to bottom, var(--ink) 75%, rgba(20, 16, 10, 0));
  transition: top 220ms ease;
}
.campo-wrap {
  position: relative;
  max-width: 620px;
  margin: 0 auto;
}
.campo-wrap svg {
  position: absolute;
  left: 17px;
  top: 50%;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  stroke: var(--muted);
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}
.campo {
  width: 100%;
  background: rgba(244, 237, 224, 0.06);
  border: 1px solid rgba(244, 237, 224, 0.16);
  border-radius: 999px;
  padding: 16px 48px;
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}
.campo::placeholder {
  color: rgba(167, 154, 131, 0.65);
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
  background: rgba(244, 237, 224, 0.1);
  color: var(--cream);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.filtros {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
  flex-wrap: wrap;
}
.atalhos {
  /* 2 × 2 (com 4 atalhos, o auto-fit deixava 3 + 1 sobrando) */
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;
  width: min(1040px, calc(100% - 32px)); margin: 8px auto 24px;
}
.atalho {
  display: flex; align-items: center; gap: 16px; min-width: 0;
  padding: 16px 16px; border-radius: 16px; text-decoration: none; color: var(--cream);
  background: linear-gradient(90deg, rgba(var(--gold-rgb), 0.1), rgba(var(--gold-rgb), 0.02));
  border: 1px solid rgba(var(--gold-rgb), 0.24);
}
.atalho:hover, .atalho:focus-visible { border-color: rgba(var(--gold-rgb), 0.6); outline: none; }
.atalho-icone { width: 40px; height: 40px; flex: 0 0 auto; display: grid; place-items: center; border-radius: 12px; background: rgba(var(--gold-rgb), 0.14); }
.atalho-icone svg, .atalho-seta { width: 18px; height: 18px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.atalho-texto { flex: 1; min-width: 0; display: grid; gap: 4px; }
.atalho-texto strong { font-family: var(--ui); font-size: 14px; }
.atalho-texto small { color: var(--muted); font-size: 12px; }
.nome-curto { display: none; }
/* celular: 4 ícones lado a lado, com o nome curto embaixo (os cartões ocupavam a tela inteira) */
@media (max-width: 599px) {
  .atalhos { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 16px; }
  .atalho { flex-direction: column; justify-content: flex-start; gap: 8px; padding: 8px 4px; text-align: center; background: none; border: 0; }
  .atalho-icone { width: 56px; height: 56px; border-radius: 16px; border: 1px solid rgba(var(--gold-rgb), 0.24); background: rgba(var(--gold-rgb), 0.12); }
  .atalho:hover .atalho-icone, .atalho:focus-visible .atalho-icone { border-color: rgba(var(--gold-rgb), 0.6); }
  .atalho-icone svg { width: 24px; height: 24px; }
  .atalho-texto { flex: 0 0 auto; width: 100%; }
  .atalho-texto strong { font-size: 11px; font-weight: 600; line-height: 1.2; color: rgba(246, 239, 221, 0.86); }
  .atalho-texto small, .atalho-seta, .nome-longo { display: none; }
  .nome-curto { display: inline; }
}
.secao {
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  text-align: center;
  margin: 8px 0 16px;
}
.resultado-grupo,
.entidades,
.resultado-especial {
  margin-bottom: 32px;
}
.termos-lista {
  max-width: 820px;
  margin: 0 auto;
  padding: 0 16px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.termo-chip:hover,
.termo-chip.selecionada {
  border-color: rgba(var(--gold-rgb), 0.55);
  background: rgba(var(--gold-rgb), 0.08);
}
.termo-chip small {
  font-size: 10.5px;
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
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.035);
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
  font-size: 12px;
  color: var(--muted);
  margin: 0 24px;
}
.mais {
  text-align: center;
  margin-top: 32px;
}
.mais .btn:disabled {
  opacity: 0.55;
  pointer-events: none;
}
@media (max-width: 560px) {
  .filtros {
    justify-content: flex-start;
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 0 4px 4px;
  }

  .filtros::-webkit-scrollbar {
    display: none;
  }

  .filtros .chip {
    flex: 0 0 auto;
  }

  .termos-lista {
    grid-template-columns: 1fr;
  }
}
</style>
