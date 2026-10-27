<script setup>
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import ModalAgenda from '@/components/ajustes/ModalAgenda.vue'
import { agendaAplicada } from '@/utils/agenda'
import { usePlano } from '@/composables/usePlano'
import { useContaStore } from '@/stores/conta'
import GradeMidias from '@/components/GradeMidias.vue'
import ContinuarAssistindo from '@/components/ContinuarAssistindo.vue'
import BotaoStreamings from '@/components/BotaoStreamings.vue'
import ModalFiltros from '@/components/ModalFiltros.vue'
import { useConfigStore } from '@/stores/config'
import { useSessaoStore, FILTROS_CONTEUDO, FILTROS_RAPIDOS } from '@/stores/sessao'
import { useUiStore } from '@/stores/ui'
import { temChave } from '@/services/tmdb/cliente'
import { chaveData } from '@/utils/midia'
import ArteTopo from '@/components/ArteTopo.vue'

const config = useConfigStore()
const sessao = useSessaoStore()
const ui = useUiStore()
const conta = useContaStore()

const hoje = new Date()
const indiceHoje = hoje.getDay()
const editandoAgenda = ref(false)
const plano = usePlano()

/* data real do dia escolhido, dentro da semana atual */
const dataSelecionada = computed(() => {
  const d = new Date(hoje)
  d.setDate(hoje.getDate() - indiceHoje + sessao.diaSelecionado)
  return d
})
const ehHoje = computed(() => chaveData(dataSelecionada.value) === chaveData(hoje))
// a agenda que vale: sem plano para mexer, é a padrão (utils/planos.js)
const agenda = computed(() => agendaAplicada(config.agenda, conta.plano))
const dia = computed(() => agenda.value[sessao.diaSelecionado])
const dataExtenso = computed(() =>
  dataSelecionada.value.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
)

/* mudou dia, tipo, gênero, chip ou filtro dos Ajustes: sorteia de novo */
watch(
  () => [
    sessao.diaSelecionado,
    sessao.tipoConteudo,
    sessao.filtroRapido,
    dia.value?.genero,
    JSON.stringify(config.filtros),
    JSON.stringify(sessao.filtrosExtras),
  ],
  () => sessao.garantirSorteio(),
)

/* centraliza o dia escolhido na barra da semana */
const trilho = ref(null)
async function centralizarDia() {
  await nextTick()
  const botao = trilho.value?.querySelector('[aria-current="true"]')
  if (botao)
    trilho.value.scrollLeft =
      botao.offsetLeft + botao.offsetWidth / 2 - trilho.value.offsetWidth / 2
}
onMounted(() => {
  sessao.definirModo('sessao')
  if (temChave()) sessao.garantirSorteio()
  centralizarDia()
})
watch(() => sessao.diaSelecionado, centralizarDia)

/* "Decide por mim": escolhe 1 dos 4, faz ele pulsar e abre */
const destaque = ref(null)
function decidir() {
  if (!sessao.midias.length) return
  const escolhido = sessao.midias[Math.floor(Math.random() * sessao.midias.length)]
  destaque.value = escolhido.chave
  setTimeout(() => {
    destaque.value = null
    ui.abrirDetalhes(escolhido)
  }, 450)
}

/* ── Meus streamings (botão ao lado da aba de tipo) ── */
const filtrosAberto = ref(false)

const mensagemErro = computed(() => {
  const dicas = []
  if (sessao.filtroRapido !== 'sugestao') dicas.push('Tente outro filtro acima.')
  if (sessao.extrasAtivos) dicas.push('Seus filtros extras podem estar restritivos demais.')
  if (config.filtros.streamingAtivo && config.filtros.streamingSelecionados.length)
    dicas.push('Seu filtro de streamings pode estar restritivo demais para esse gênero.')
  if (config.filtros.anoMin > 1930 || config.filtros.duracaoMax < 240)
    dicas.push('Afrouxe os filtros de época e duração.')
  return dicas.join(' ') || 'Verifique sua conexão e tente de novo.'
})
</script>

<template>
  <!-- o topo (a semana e o "Hoje é dia de…") com a arte das telas de conteúdo atrás (ArteTopo) -->
  <div class="topo-sessao">
  <ArteTopo />
  <div ref="trilho" class="semana-trilho">
    <nav class="semana" aria-label="Programação da semana">
      <button
        v-for="(d, i) in agenda"
        :key="d.dia"
        :aria-current="String(i === sessao.diaSelecionado)"
        @click="sessao.diaSelecionado = i"
      >
        <span class="dia">{{ d.dia }}</span>
        <span class="genero">{{ d.nome }}</span>
      </button>
    </nav>
  </div>

  <header class="cabecalho">
    <p class="data">{{ dataExtenso }}</p>
    <h1>
      {{ ehHoje ? 'Hoje é dia de' : 'Dia de' }} <em>{{ dia?.nome }}</em>
    </h1>
    <div class="acoes-dia d-flex align-center justify-center flex-wrap gap-sx">
      <button v-if="!ehHoje" class="voltar-hoje" @click="sessao.diaSelecionado = indiceHoje">
        voltar para hoje
      </button>
      <!-- o gênero do dia é um ajuste: trocar daqui é onde a pessoa pensa nisso -->
      <button v-if="plano.pode('agenda')" class="voltar-hoje" @click="editandoAgenda = true">
        trocar o gênero do dia
      </button>
    </div>

    <ModalAgenda v-if="plano.pode('agenda')" :aberto="editandoAgenda" @fechar="editandoAgenda = false" />
  </header>
  </div>

  <div class="tipo-trilho">
    <nav class="tipos-conteudo" aria-label="Tipo de conteúdo">
      <button
        v-for="tipo in FILTROS_CONTEUDO"
        :key="tipo.id"
        class="tipo-conteudo"
        :class="{ ativo: sessao.tipoConteudo === tipo.id }"
        :aria-pressed="sessao.tipoConteudo === tipo.id"
        @click="sessao.tipoConteudo = tipo.id"
      >
        {{ tipo.rotulo }}
      </button>
    </nav>
    <BotaoStreamings />
  </div>

  <div class="chips-trilho">
    <div class="chips">
      <button
        v-for="f in FILTROS_RAPIDOS"
        :key="f.id"
        class="chip"
        :class="{ ativo: sessao.filtroRapido === f.id }"
        @click="sessao.filtroRapido = f.id"
      >
        {{ f.rotulo }}
      </button>
      <!-- filtros extras: depois dos chips, com a quantidade aplicada -->
      <button
        class="chip botao-filtros"
        :class="{ ativo: sessao.extrasAtivos }"
        :aria-label="sessao.extrasAtivos ? `Filtros: ${sessao.extrasAtivos} aplicados` : 'Filtros'"
        @click="filtrosAberto = true"
      >
        <IconeApp nome="filtro" />
        Filtros
        <span v-if="sessao.extrasAtivos" class="filtros-total">{{ sessao.extrasAtivos }}</span>
      </button>
    </div>
  </div>

  <!-- Continuar Assistindo é da conta: só aparece para quem entrou com o Google -->
  <ContinuarAssistindo v-if="conta.pareceGoogle" />

  <EstadoVazio v-if="!temChave()" titulo="Falta a chave da API">
    <template #texto>Crie o arquivo <code>.env.local</code> com a sua <code>VITE_TMDB_KEY</code> e reinicie o <code>npm run dev</code>.</template>
  </EstadoVazio>
  <EstadoVazio v-else-if="sessao.estado === 'erro'" titulo="Não deu para carregar" :texto="mensagemErro" />
  <GradeMidias
    v-else
    :midias="sessao.midias"
    :esqueletos="sessao.estado === 'carregando' ? 4 : 0"
    :destaque="destaque"
  />

  <footer class="rodape">
    <button
      class="decidir"
      :disabled="sessao.estado !== 'pronto' || Boolean(destaque)"
      @click="decidir"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <circle cx="8.5" cy="8.5" r="1" />
        <circle cx="15.5" cy="8.5" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="8.5" cy="15.5" r="1" />
        <circle cx="15.5" cy="15.5" r="1" />
      </svg>
      Decide por mim
    </button>
    <button class="sortear" :disabled="sessao.estado === 'carregando'" @click="sessao.sortear()">
      Sortear 4 novos títulos
    </button>
    <p class="credito">
      Dados de <a href="https://www.themoviedb.org/" target="_blank" rel="noopener">TMDB</a>
    </p>
  </footer>

  <ModalFiltros :aberto="filtrosAberto" @fechar="filtrosAberto = false" />
</template>

<style scoped>
/* o topo com a arte: ela vai atrás (ArteTopo, z-index -1) */
.topo-sessao { position: relative; isolation: isolate; padding-bottom: 24px; }
.semana-trilho {
  overflow-x: auto;
  scrollbar-width: none;
  border-top: 1px solid rgba(var(--cream-rgb), 0.12);
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.12);
margin-bottom: 32px;
}
.semana-trilho::-webkit-scrollbar {
  display: none;
}
.semana {
  display: flex;
padding: 0 16px;
  width: max-content;
  min-width: 100%;
  justify-content: center;
}
.semana button {
  position: relative;
  flex: 0 0 auto;
  background: none;
  border: 0;
padding: 16px 16px;
  cursor: pointer;
  color: var(--muted);
  font-family: var(--ui);
  text-align: center;
  transition: color 0.18s;
}
.semana button::after {
  content: '';
  position: absolute;
bottom: 0;
left: 16px;
right: 16px;
  height: 2px;
  background: var(--gold);
border-radius: 4px 4px 0 0;
  transform: scaleX(0);
  transition: transform 0.22s ease;
}
.semana button[aria-current='true'] {
  color: var(--gold);
}
.semana button[aria-current='true']::after {
  transform: scaleX(1);
}
.semana button:hover {
  color: var(--cream);
}
.dia {
  display: block;
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
margin-bottom: 8px;
}
.genero {
  display: block;
font-size: 12px;
  white-space: nowrap;
  opacity: 0.8;
}
.cabecalho {
  text-align: center;
padding: 0 16px;
margin-bottom: 24px;
}
.data {
font-size: 12px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--muted);
margin: 0 0 16px;
}
h1 {
  font-family: var(--display);
  font-weight: 600;
  font-size: clamp(32px, 10vw, 64px);
  line-height: 1.05;
margin: 0;
}
h1 em {
  font-style: italic;
  color: var(--gold);
}
.acoes-dia { margin-top: 16px; }
.voltar-hoje {
  background: none;
  border: 1px solid rgba(var(--cream-rgb), 0.22);
  color: var(--cream);
  font-family: var(--ui);
font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
padding: 8px 16px;
  border-radius: 999px;
  cursor: pointer;
}
.voltar-hoje:hover {
  border-color: var(--gold);
  color: var(--gold);
}
.tipo-trilho {
  display: flex;
  justify-content: center;
  align-items: center;
gap: 8px;
margin: 0 16px 16px;
}
.tipos-conteudo {
  display: inline-flex;
  align-items: center;
gap: 4px;
padding: 4px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  border-radius: 999px;
  background: rgba(var(--cream-rgb), 0.025);
}
.tipo-conteudo {
  min-width: 86px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
padding: 8px 16px;
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: color 0.18s,
    background 0.18s,
    box-shadow 0.18s;
}
.tipo-conteudo:hover {
  color: var(--cream);
}
/* celular estreito: abas mais justas para caber o botão de streamings ao lado */
@media (max-width: 420px) {
  .tipo-conteudo {
    min-width: 0;
padding: 8px 16px;
    letter-spacing: 0.12em;
  }
}
.tipo-conteudo.ativo {
  color: var(--sobre-destaque);
  background: var(--gold);
  box-shadow: 0 6px 18px rgba(var(--gold-rgb), 0.2);
}
.botao-filtros {
  display: inline-flex;
  align-items: center;
gap: 8px;
}
.botao-filtros svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
}
/* quantidade de filtros aplicados, dentro do botão */
.filtros-total {
  min-width: 18px;
  height: 18px;
padding: 0 8px;
  border-radius: 999px;
  display: inline-grid;
  place-items: center;
  background: var(--sobre-destaque);
  color: var(--gold);
font-size: 12px;
  font-weight: 800;
}
.chips-trilho {
  overflow-x: auto;
  scrollbar-width: none;
margin-bottom: 24px;
}
.chips-trilho::-webkit-scrollbar {
  display: none;
}
.chips {
  display: flex;
gap: 8px;
padding: 0 16px;
  width: max-content;
  min-width: 100%;
  justify-content: center;
}
.estado code {
  background: var(--ink-2);
padding: 4px 8px;
border-radius: 4px;
  color: var(--gold);
font-size: 12px;
}
.rodape {
  text-align: center;
margin-top: 48px;
padding: 0 16px;
}
.decidir {
  display: inline-flex;
  align-items: center;
gap: 8px;
  background: linear-gradient(180deg, var(--gold), var(--gold-escuro));
  border: 0;
  color: var(--sobre-destaque);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
padding: 16px 24px;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(var(--gold-rgb), 0.3);
margin-bottom: 16px;
  transition: transform 0.15s,
    box-shadow 0.15s;
}
.decidir:hover {
  transform: translateY(-2px);
}
.decidir:disabled {
  opacity: 0.6;
  pointer-events: none;
}
.decidir svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.decidir circle {
  fill: currentColor;
  stroke: none;
}
.sortear {
  display: block;
margin: 0 auto;
  background: none;
  border: 1px solid rgba(var(--cream-rgb), 0.2);
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
padding: 8px 24px;
  border-radius: 999px;
  cursor: pointer;
}
.sortear:hover {
  border-color: var(--cream);
  color: var(--cream);
}
.sortear:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.credito {
margin-top: 16px;
font-size: 12px;
  letter-spacing: 0.1em;
  color: rgba(155, 141, 164, 0.6);
}
.credito a {
  color: inherit;
}

@media (max-width: 520px) {
  .tipos-conteudo {
    width: min(100%, 360px);
  }
  .tipo-conteudo {
    flex: 1;
    min-width: 0;
    padding-inline: 16px;
  }
}
</style>
