<script setup>
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import CarrosselEscolhas from '@/components/CarrosselEscolhas.vue'
import BannerEscolhas from '@/components/BannerEscolhas.vue'
import ContinuarAssistindo from '@/components/ContinuarAssistindo.vue'
import QueroVerHoje from '@/components/QueroVerHoje.vue'
import AgoraNaPluto from '@/components/AgoraNaPluto.vue'
import SuasEstreias from '@/components/SuasEstreias.vue'
import PorqueVoceViu from '@/components/PorqueVoceViu.vue'
import FaixaDublagem from '@/components/FaixaDublagem.vue'
import GratisNosStreamings from '@/components/GratisNosStreamings.vue'
import { MOMENTOS } from '@/utils/inicio'
import { ehSecaoDeLista, idDaLista, secoesVisiveis } from '@/utils/secoesInicio'
import FaixaDeLista from '@/components/FaixaDeLista.vue'
import SecaoPreguicosa from '@/components/SecaoPreguicosa.vue'
import { useListasStore } from '@/stores/listas'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import BotaoStreamings from '@/components/BotaoStreamings.vue'
import { useSessaoStore, FILTROS_CONTEUDO, TV_SUBTIPOS_BR } from '@/stores/sessao'
import { useConfigStore, CATALOGO_GENEROS } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { temChave } from '@/services/tmdb'
import { useLocalStorage } from '@vueuse/core'
import { LIMITE_SORTEIOS, registrarSorteio, restantesHoje } from '@/utils/limiteSorteio'
import IndicadorPuxar from '@/components/IndicadorPuxar.vue'
import { usePuxarAtualizar } from '@/composables/usePuxarAtualizar'


const carrossel = ref(null) // setas do cabeçalho controlam o carrossel

const sessao = useSessaoStore()
// celular: puxar a página para baixo no topo sorteia novas sugestões
const { puxada, atualizando, LIMITE } = usePuxarAtualizar(() => sortearNovamente())
const config = useConfigStore()
const listas = useListasStore()
// cartões ou banner nas Sugestões: Perfil → Aparência
const formaDasSugestoes = computed(() => (config.aparencia?.sugestoes === 'banner' ? BannerEscolhas : CarrosselEscolhas))
// seções na ordem escolhida em Ajustes (só as ligadas)
// as listas entram na conta: uma lista promovida vira a seção `lista:<id>` (utils/secoesInicio.js)
const secoes = computed(() => secoesVisiveis(config.home, listas.listas))
/*
 * Atalho "/?abrir=hoje" com a seção escondida: a Início monta só o modal (QueroVerHoje.vue).
 * Liga e não desliga — o modal limpa o endereço ao abrir, e desmontar junto o fecharia.
 */
const route = useRoute()
const hojeSoModal = ref(false)
watch(() => route.query.abrir, (abrir) => {
  if (abrir === 'hoje' && !secoes.value.includes('hoje')) hojeSoModal.value = true
}, { immediate: true })
const ui = useUiStore()
const conta = useContaStore()

/* "Sortear novamente" (botão e puxar no celular): até 5 por dia para quem não é admin */
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const sorteiosHoje = useLocalStorage('mustwatch:sorteios', null)
const agoraSorteio = ref(Date.now()) // atualiza ao voltar para a tela (vira o dia)
const restantes = computed(() => (ehAdmin.value ? Infinity : restantesHoje(sorteiosHoje.value, agoraSorteio.value)))
function sortearNovamente() {
  agoraSorteio.value = Date.now()
  if (sessao.estado === 'carregando') return
  if (restantes.value <= 0) {
    ui.avisar(`Você já sorteou ${LIMITE_SORTEIOS} vezes hoje. Amanhã tem mais; até lá, dá para trocar os filtros`)
    return
  }
  if (!ehAdmin.value) sorteiosHoje.value = registrarSorteio(sorteiosHoje.value, agoraSorteio.value)
  return sessao.sortear()
}

/*
 * Boas-vindas: depois do 1º login, pergunta uma vez quais streamings a pessoa assina (é o que mais
 * melhora "onde assistir" e as sugestões). Responder ou "Agora não" não pergunta de novo; muda em Ajustes.
 */
/*
 * Os dois modais da Início juntos pesavam ~45 kB que todo mundo baixava ao abrir o app,
 * mesmo sem abrir modal nenhum — e a Início é a primeira tela de todo mundo.
 * Carregam no primeiro clique. O `v-if` pelo "jaAbriu" é o que faz a conta fechar: com o
 * componente sempre renderizado (só com :aberto="false"), o import aconteceria no mount
 * do mesmo jeito. E o "jaAbriu" não volta para false, senão a animação de fechar morreria
 * junto com o componente.
 */
const ModalStreamings = defineAsyncComponent(() => import('@/components/ModalStreamings.vue'))
const ModalFiltros = defineAsyncComponent(() => import('@/components/ModalFiltros.vue'))
const jaAbriuStreamings = ref(false)
const jaAbriuFiltros = ref(false)

const streamingsAberto = ref(false)
const CHAVE_PERGUNTA_STREAMINGS = 'mustwatch:perguntou-streamings'
const semServicos = () => !(config.filtros.streamingSelecionados || []).length
function perguntarStreamings() {
  if (!conta.conectadoGoogle || !semServicos()) return
  try { if (localStorage.getItem(CHAVE_PERGUNTA_STREAMINGS)) return } catch { return }
  // espera a Início aparecer e as preferências da conta chegarem (quem já escolheu em outro aparelho não é perguntado)
  setTimeout(() => {
    if (!semServicos() || !conta.conectadoGoogle) return
    try { localStorage.setItem(CHAVE_PERGUNTA_STREAMINGS, String(Date.now())) } catch { /* sem armazenamento */ }
    jaAbriuStreamings.value = true
    streamingsAberto.value = true
  }, 3000)
}
watch(() => conta.conectadoGoogle, perguntarStreamings, { immediate: true })
const filtrosAberto = ref(false)
function abrirFiltros() {
  jaAbriuFiltros.value = true
  filtrosAberto.value = true
}
const historico = useHistoricoStore()

const GENEROS_FILMES_RAPIDOS = [28, 12, 35, 18, 27, 10749]
const generosFilmes = GENEROS_FILMES_RAPIDOS
  .map((id) => CATALOGO_GENEROS.find((g) => g.id === id))
  .filter(Boolean)

function selecionarGeneroFilme(id) {
  sessao.aplicarExtras({
    ...sessao.filtrosExtras,
    generos: id == null ? [] : [id],
  })
}

const filtrosAtivos = computed(() => {
  const extras = sessao.extrasAtivos
  const rapido = sessao.filtroRapido !== 'sugestao' ? 1 : 0
  return extras + rapido
})

// filtro de momento: um por vez; tocar no ativo desliga (trocar não gasta sorteio)
const alternarMomento = (id) => { sessao.momento = sessao.momento === id ? null : id }

function atualizarModo() {
  sessao.definirModo('home')
  if (temChave()) sessao.garantirSorteio()
}

watch(
  () => [
    sessao.tipoConteudo,
    sessao.tvSubtipo,
    sessao.filtroRapido,
    sessao.momento,
    JSON.stringify(config.filtros),
    JSON.stringify(sessao.filtrosExtras),
  ],
  () => {
    if (sessao.modo === 'home') sessao.garantirSorteio()
  },
)

onMounted(() => {
  atualizarModo()
  agoraSorteio.value = Date.now()
})

/*
 * "Já vi" num cartão: vai para Assistidos ("vi antes", sem nota) e o cartão dá lugar a outro
 * título do mesmo tipo, sem gastar sorteio. A arte do novo é baixada antes da troca.
 * "Desfazer" no aviso tira de Assistidos e devolve o título ao lugar.
 */
const trocando = ref(null)
async function jaVi(m) {
  if (trocando.value) return
  if (!(await ui.exigirLogin('visto', () => jaVi(m)))) return
  trocando.value = m.chave
  const jaEstava = historico.jaAssistiu(m.chave)
  if (!jaEstava) historico.marcar(m, 'antes')
  try {
    const novo = await sessao.candidatoNoLugar(m.chave)
    if (novo) {
      await carrossel.value?.prepararArte(novo)
      sessao.substituir(m.chave, novo)
    }
    const desfazer = jaEstava ? null : () => {
      historico.desmarcar(m.chave)
      if (novo) sessao.substituir(novo.chave, m)
    }
    ui.avisar(novo ? `“${m.titulo}” foi para Assistidos ✓` : `“${m.titulo}” foi para Assistidos ✓ (sem outro título para pôr no lugar)`, { desfazer })
  } catch {
    ui.avisar(`“${m.titulo}” foi para Assistidos ✓`)
  } finally {
    trocando.value = null
  }
}
</script>

<template>
  <div class="home">
    <IndicadorPuxar :puxada="puxada" :limite="LIMITE" :atualizando="atualizando" />

    <!-- Seções na ordem da pessoa (Ajustes → Conteúdo → Seções da Início; padrão em
         utils/secoesInicio.js: primeiro o que é seu — continuar e as suas estreias —, depois as
         sugestões e o que puxa pelo gosto, a dublagem e o grátis). Desligada nem é montada. -->
    <QueroVerHoje v-if="hojeSoModal" so-modal />
    <template v-for="secao in secoes" :key="secao">
      <!-- "o que é seu" abre no topo da página por padrão, mas a ordem é da pessoa: se ela
           mandou para baixo, não há motivo para consultar antes de aparecer -->
      <!-- o decide-por-mim: nada é consultado enquanto ninguém abrir, então não vai no preguiçoso -->
      <QueroVerHoje v-if="secao === 'hoje'" />
      <template v-else-if="secao === 'continuar'">
        <SecaoPreguicosa v-if="conta.conectadoGoogle"><ContinuarAssistindo /></SecaoPreguicosa>
      </template>
      <SecaoPreguicosa v-else-if="secao === 'estreias'"><SuasEstreias /></SecaoPreguicosa>
      <template v-else-if="secao === 'sugestoes'">
        <!-- título principal da Início (h1); as setas são as do carrossel -->
        <CabecalhoSecao
          id="sugestoes"
          titulo="Sugestões para Você"
          nivel="h1"
          secao-inicio="sugestoes"
          rotulo-voltar="Sugestão anterior"
          rotulo-avancar="Próxima sugestão"
          :setas="sessao.midias.length > 1"
          :pode-voltar="Boolean(carrossel?.podeVoltar)"
          :pode-avancar="Boolean(carrossel?.podeAvancar)"
          @voltar="carrossel?.anterior()"
          @avancar="carrossel?.proximo()"
        />

        <section class="controle" aria-label="Filtros de descoberta">
          <nav v-indicador class="tipos" aria-label="Tipo de conteúdo">
            <button
              v-for="tipo in FILTROS_CONTEUDO"
              :key="tipo.id"
              class="tipo"
              :class="{ ativo: sessao.tipoConteudo === tipo.id }"
              :aria-pressed="sessao.tipoConteudo === tipo.id"
              @click="sessao.tipoConteudo = tipo.id"
            >
              {{ tipo.rotulo === 'TODOS' ? 'Todos' : tipo.rotulo }}
            </button>
          </nav>

          <div class="acoes">
            <BotaoStreamings />
            <button
              class="filtros"
              :class="{ ativo: filtrosAtivos }"
              :aria-label="filtrosAtivos ? `Filtros: ${filtrosAtivos} aplicados` : 'Filtros'"
              @click="abrirFiltros"
            >
              <IconeApp nome="filtro" />
              <span>Filtros</span>
              <b v-if="filtrosAtivos">{{ filtrosAtivos }}</b>
            </button>
          </div>
        </section>

        <!-- momento: o "decide por mim" de verdade — a pessoa diz o que quer e o sorteio segue -->
        <nav class="subtipos-tv momentos" aria-label="Para que momento">
          <button
            v-for="m in MOMENTOS"
            :key="m.id"
            class="subtipo"
            :class="{ ativo: sessao.momento === m.id }"
            :aria-pressed="sessao.momento === m.id"
            :title="m.dica"
            @click="alternarMomento(m.id)"
          >
            {{ m.rotulo }}
          </button>
        </nav>

        <nav v-if="sessao.tipoConteudo === 'serie'" class="subtipos-tv" aria-label="Formato de TV">
          <button
            v-for="subtipo in TV_SUBTIPOS_BR"
            :key="subtipo.id"
            class="subtipo"
            :class="{ ativo: sessao.tvSubtipo === subtipo.id }"
            :aria-pressed="sessao.tvSubtipo === subtipo.id"
            @click="sessao.tvSubtipo = subtipo.id"
          >
            {{ subtipo.rotulo }}
          </button>
        </nav>

        <nav v-if="sessao.tipoConteudo === 'filme'" class="subtipos-filmes" aria-label="Gêneros de filmes">
          <button
            class="subtipo"
            :class="{ ativo: sessao.filtrosExtras.generos.length === 0 }"
            :aria-pressed="sessao.filtrosExtras.generos.length === 0"
            @click="selecionarGeneroFilme(null)"
          >
            Todos
          </button>
          <button
            v-for="genero in generosFilmes"
            :key="genero.id"
            class="subtipo"
            :class="{ ativo: sessao.filtrosExtras.generos.length === 1 && sessao.filtrosExtras.generos[0] === genero.id }"
            :aria-pressed="sessao.filtrosExtras.generos.length === 1 && sessao.filtrosExtras.generos[0] === genero.id"
            @click="selecionarGeneroFilme(genero.id)"
          >
            {{ genero.nome }}
          </button>
          <button class="subtipo subtipo-mais" type="button" @click="abrirFiltros">
            Mais gêneros
          </button>
        </nav>

        <section class="escolhas m-b-md">

          <EstadoVazio v-if="!temChave()" titulo="Falta a chave da API">
            <template #texto>Crie o arquivo <code>.env.local</code> com a sua <code>VITE_TMDB_KEY</code> e reinicie o <code>npm run dev</code>.</template>
          </EstadoVazio>
          <EstadoVazio
            v-else-if="sessao.estado === 'erro'"
            titulo="Não deu para carregar"
            texto="Não encontramos títulos suficientes com os filtros atuais. Tente remover algum filtro e sortear novamente." />
          <!-- cartões ou banner: Perfil → Aparência. Os dois têm o mesmo contrato (ver
               BannerEscolhas.vue), então só o componente muda -->
          <component
            :is="formaDasSugestoes"
            v-else
            :ref="(el) => (carrossel = el)"
            :midias="sessao.midias"
            :carregando="sessao.estado === 'carregando'"
            :trocando="trocando"
            @ja-vi="jaVi"
          />

          <div class="acoes-sorteio">
            <button
              class="sortear"
              :disabled="sessao.estado === 'carregando' || restantes <= 0"
              :title="restantes <= 0 ? 'Sem sorteios por hoje: volta amanhã' : ''"
              @click="sortearNovamente"
            >
              <span aria-hidden="true">🎲</span>
              {{ restantes <= 0 ? 'Volta amanhã' : 'Sortear novamente' }}
              <span v-if="Number.isFinite(restantes) && restantes > 0" class="sortear-restantes" :aria-label="`${restantes} restantes hoje`">{{ restantes }}</span>
            </button>
          </div>
        </section>
      </template>
      <!-- as faixas abaixo das Sugestões só se montam ao chegar perto da tela, porque cada
           uma consulta ao montar (SecaoPreguicosa.vue). O que já estiver visível monta na
           hora: o observador não espera rolagem nenhuma. -->
      <SecaoPreguicosa v-else-if="secao === 'porque'"><PorqueVoceViu /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === 'dublagem'"><FaixaDublagem /></SecaoPreguicosa>
      <!-- filmes passando agora nos canais grátis da Pluto TV -->
      <SecaoPreguicosa v-else-if="secao === 'pluto'"><AgoraNaPluto /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === 'gratis'"><GratisNosStreamings /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="ehSecaoDeLista(secao)" :key="secao">
        <FaixaDeLista :lista-id="idDaLista(secao)" />
      </SecaoPreguicosa>
    </template>

    <p class="credito">
      Dados de <a href="https://www.themoviedb.org/" target="_blank" rel="noopener">TMDB</a>
    </p>
  </div>

  <ModalStreamings v-if="jaAbriuStreamings" :aberto="streamingsAberto" boas-vindas @fechar="streamingsAberto = false" />
  <ModalFiltros v-if="jaAbriuFiltros" :aberto="filtrosAberto" @fechar="filtrosAberto = false" />
</template>

<style scoped>
.home {
  /* container do conteúdo (o menu do topo fica num maior, de 1180px): tudo da Início
     começa e termina nesta linha — as seções não têm largura nem margem lateral próprias */
  width: min(1072px, calc(100% - 32px));
  margin: 0 auto;
  padding-block: 24px;
}
/* mesmo peso dos títulos das outras faixas (a Início agora tem várias, uma embaixo da outra) */
h1.cabecalho-secao-titulo { margin: 0; font-weight: inherit; }
/* celular: sem o menu do topo, a página sobe e o título fica no alto */
@media (max-width: 560px) {
  .home { margin-top: calc(-1 * var(--topo-pagina) + env(safe-area-inset-top, 0px) + 16px); padding-top: 0; }
}
.controle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
margin: 0 0 16px;
padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
border-radius: 16px;
  background: rgba(31, 24, 16, 0.68);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.tipos {
  display: flex;
gap: 4px;
  --ind-raio: 8px; /* indicador deslizante com o mesmo canto das abas */
}
.tipo,
.filtros,
.sortear {
  border: 0;
  font-family: var(--ui);
  cursor: pointer;
}
.tipo {
padding: 8px 16px;
border-radius: 8px;
  background: transparent;
  color: var(--muted);
font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.tipo.ativo {
  background: var(--gold);
  color: var(--sobre-destaque);
}
.subtipos-tv,
.subtipos-filmes {
  display: flex;
  gap: 8px;
  width: 100%;
  margin: 8px 0 32px;
  padding: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
/* momento logo acima dos gêneros/formatos: as duas linhas ficam juntas */
.momentos:has(+ .subtipos-tv, + .subtipos-filmes) { margin-bottom: 8px; }
.subtipos-tv::-webkit-scrollbar,
.subtipos-filmes::-webkit-scrollbar { display: none; }
.subtipo {
  flex: 0 0 auto;
  padding: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font: 700 12px/1 var(--ui);
  cursor: pointer;
  white-space: nowrap;
}
.subtipo.ativo {
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
}
.subtipo-mais {
  border: 1px solid rgba(244, 237, 224, 0.12);
  color: var(--cream);
}
.subtipo-mais:hover {
  border-color: rgba(var(--gold-rgb), 0.5);
}
.acoes {
  display: flex;
  align-items: center;
gap: 8px;
}
.filtros {
  position: relative;
  display: inline-flex;
  align-items: center;
gap: 8px;
  min-height: 32px;
padding: 0 16px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.025);
  color: var(--muted);
font-size: 12px;
  font-weight: 700;
}
.filtros:hover,
.filtros.ativo {
  color: var(--cream);
  border-color: rgba(var(--gold-rgb), 0.5);
}
.filtros svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}
.filtros b {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
padding: 0 8px;
  border-radius: 999px;
  background: var(--gold);
  color: var(--sobre-destaque);
font-size: 12px;
}
.escolhas {
  margin-top: 0;
}
/* Continuar assistindo agora vem depois das escolhas: espaço em cima, não embaixo */
.continuar { margin: 40px auto 0; }
.acoes-sorteio {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
gap: 8px;
margin-top: 24px;
}
.sortear {
  min-height: 44px;
padding: 0 16px;
  border-radius: 999px;
font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
/* única ação do sorteio (o "Decide por mim" saiu): botão principal, dourado */
.sortear {
  background: var(--gold);
  color: var(--sobre-destaque);
  box-shadow: 0 10px 24px rgba(var(--gold-rgb), 0.2);
}
.sortear:hover {
  filter: brightness(1.06);
}
/* sorteios que ainda restam hoje (não aparece para admin) */
.sortear-restantes {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  margin-left: 8px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(35, 24, 3, 0.16);
  color: var(--sobre-destaque);
  font-size: 11px;
  letter-spacing: 0;
}
.sortear:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.credito {
margin: 32px 0 0;
  text-align: center;
  color: rgba(167, 154, 131, 0.55);
font-size: 12px;
  letter-spacing: 0.08em;
}
.credito a { color: inherit; }
@media (max-width: 600px) {
  .controle {
    margin-inline: 0;
    flex-wrap: nowrap; /* filtros de tipo e botões sempre na mesma linha */
    gap: 8px;
  }
  .tipos { min-width: 0; }
  /* celular: abas e botões compactos para caber numa linha só (8 px, no padrão de 8) */
  .tipo {
    padding-inline: 8px;
  }
  .filtros span {
    display: none;
  }
  .filtros {
    padding-inline: 8px;
  }
  }
</style>
