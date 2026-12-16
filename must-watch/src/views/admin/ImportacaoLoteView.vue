<script setup>
/*
 * Importação de dublagens em lote (admin).
 * Percorre uma categoria da Dublagem Wiki, página por página, e importa o que for seguro. O
 * progresso fica salvo neste navegador e no banco: dá para pausar, fechar a aba e continuar
 * depois de onde parou. A lógica toda está em composables/useImportacaoLote.js (motor em
 * composables/motorImportacaoLote.js, regras em utils/importacaoLote.js). Embaixo, o "Completar
 * versões pela wiki" das obras já importadas (components/admin/CompletarVersoes.vue) e os "Nomes dos
 * personagens" da dublagem brasileira (components/admin/NomesPersonagens.vue).
 * Gravações do dia: perto do limite grátis do Firestore, pausa e continua quando a franquia renova
 * (4h em Brasília); "Começar de madrugada" já começa esperando (utils/franquiaDiaria.js).
 * No computador (tela larga), o resumo de tudo na coluna ao lado (components/admin/ResumoDoLote.vue).
 * As categorias numa lista (CampoSelect), com ✓ nas concluídas e "em andamento" nas começadas: o progresso
 * de todas vem de indices/importacaoLote (1 leitura ao abrir e ao parar).
 */
import { computed, onMounted, ref, watch } from 'vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import Abas from '@/components/Abas.vue'
import { useRoute, useRouter } from 'vue-router'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import { PAGINAS_DA_SIMULACAO } from '@/utils/simulacaoLote'
import NumerosDoLote from '@/components/admin/NumerosDoLote.vue'
import RegistroDoLote from '@/components/admin/RegistroDoLote.vue'
import CompletarVersoes from '@/components/admin/CompletarVersoes.vue'
import CompletarComDublanet from '@/components/admin/CompletarComDublanet.vue'
import LoteDublanetManual from '@/components/admin/LoteDublanetManual.vue'
import ResumoDoLote from '@/components/admin/ResumoDoLote.vue'
import NomesPersonagens from '@/components/admin/NomesPersonagens.vue'
import { useImportacaoLote } from '@/composables/useImportacaoLote'
import { CATEGORIAS, LIMITE_VISTAS, situacaoDasCategorias } from '@/utils/importacaoLote'
import { proximaRenovacao } from '@/utils/franquiaDiaria'
import { dataHora, hora } from '@/utils/datas'
import { desdeAtual } from '@/services/novidadesWiki'
import { numero } from '@/utils/numeros'

const {
  estado, registro, rodando, esperando, gravacoes, limite, atual, retomadoDoBanco, buscandoErros, jaComecou, totalVistas, categoriaAtual, completarDublanet,
  iniciar, pausar, trocarCategoria, recomecar, esquecerVistas, refazerErros, comecarAPartirDe,
  simulando, progresso: progressoSimulacao, resultado: simulacao, simular, pararSimulacao,
} = useImportacaoLote()
// o resultado da simulação por coleção, em texto ("dublagens 8 · dubladores 120 · estudios 1")
const porColecao = computed(() => Object.entries(simulacao.value?.porColecao || {}).map(([c, n]) => `${c} ${numero(n)}`).join(' · '))

const mil = (n) => `${numero(n / 1000, 1)} mil`

/*
 * As ferramentas em abas (antes, tudo empilhado numa página só). A aba fica na URL (?aba=): o aviso
 * "DubLanet fora" do topo do admin (UsoDoDia.vue) e o push "O DubLanet voltou" abrem direto na do DubLanet.
 */
const ABAS = [
  { id: 'lote', rotulo: 'Lote da wiki' },
  { id: 'lote-dublanet', rotulo: 'Lote do DubLanet' },
  { id: 'versoes', rotulo: 'Completar versões' },
  { id: 'dublanet', rotulo: 'Completar com o DubLanet' },
  { id: 'nomes', rotulo: 'Nomes dos personagens' },
]
const route = useRoute()
const router = useRouter()
const aba = computed({
  get: () => (ABAS.some((a) => a.id === route.query.aba) ? route.query.aba : 'lote'),
  set: (id) => router.replace({ query: { ...route.query, aba: id === 'lote' ? undefined : id } }),
})

// a dica da categoria em uma linha (antes, um parágrafo de 2-3 linhas no meio do cartão)
const dicaDaCategoria = computed(() => {
  if (categoriaAtual.value.todas) return 'Percorre as "Dublagens dos anos …" e importa o que nenhuma categoria acima pegou (sem jogos).'
  if (categoriaAtual.value.novidades) return `O que mudou na wiki desde ${desdeNovidades.value}. Rode uma vez por semana (a wiki guarda ~90 dias).`
  return ''
})
// passou do limite do dia: o aviso aparece em destaque no bloco "Agora" (o uso em si já está no topo do admin)
const pausadoPeloLimite = computed(() => gravacoes.value >= limite.value)
const temAgora = computed(() => Boolean(pausadoPeloLimite.value || atual.value || rodando.value || estado.value.ultima || estado.value.aPartirDe || simulando.value || simulacao.value))

// a lista das categorias: ✓ nas concluídas, "em andamento" nas começadas (indices/importacaoLote, 1 leitura)
const progressos = ref({})
async function lerProgressos() {
  const { carregarProgressosLote } = await import('@/repositorios/dublagens/importacao')
  progressos.value = await carregarProgressosLote().catch(() => progressos.value)
}
onMounted(lerProgressos)
watch(rodando, (agora) => { if (!agora) lerProgressos() })
const COMPLEMENTO = { concluida: '✓ concluída', andamento: 'em andamento' }
const opcoesCategorias = computed(() => {
  const situacao = situacaoDasCategorias(progressos.value)
  return CATEGORIAS.map((c) => ({
    valor: c.nome,
    rotulo: c.nome,
    complemento: COMPLEMENTO[situacao[c.nome]] || '',
    descricao: c.novidades ? 'O que mudou na wiki desde a última vez' : c.todas ? 'O que não está em nenhuma categoria acima (sem os jogos)' : '',
  }))
})
const categoriaEscolhida = computed({
  get: () => estado.value.categoria,
  set: (nome) => { if (nome && nome !== estado.value.categoria) trocarCategoria(nome) },
})
// "Novidades da wiki": desde quando lê as mudanças (services/novidadesWiki.js); relido ao parar
const desdeNovidades = computed(() => {
  void rodando.value
  return dataHora(desdeAtual())
})
// a hora em que a franquia renova, no relógio daqui (4h em Brasília; 5h fora do horário de verão dos EUA)
const renova = computed(() => hora(proximaRenovacao()))

/* começar a partir de um título (ex.: depois de limpar tudo, retomar de onde parou) */
const tituloInicio = ref('')
function usarTitulo() {
  if (comecarAPartirDe(tituloInicio.value)) tituloInicio.value = ''
}
</script>

<template>
  <div class="com-resumo">
    <div class="lote d-grid gap-default">
      <!-- cada ferramenta na sua aba (?aba= na URL: o aviso "DubLanet fora" abre direto na do DubLanet) -->
      <Abas v-model="aba" :abas="ABAS" esquerda rotulo="Ferramentas de importação" />

      <template v-if="aba === 'lote'">
        <!-- 1. o que importar -->
        <section class="cartao d-grid gap-default" aria-labelledby="lote-titulo">
          <header class="d-grid gap-sx">
            <h2 id="lote-titulo" class="m-0">Lote da wiki</h2>
            <p class="dica m-0">Importa só o que é seguro: atores sem dublador, em títulos que ainda não têm dublagem.</p>
          </header>

          <CampoSelect v-model="categoriaEscolhida" :opcoes="opcoesCategorias" rotulo="Categoria" :desativado="rodando" class="categoria" />
          <p v-if="dicaDaCategoria" class="dica m-0">{{ dicaDaCategoria }}</p>

          <label class="opcao d-flex gap-sx">
            <input v-model="completarDublanet" type="checkbox" :disabled="rodando" />
            <span class="d-grid">
              <b>Completar com o DubLanet</b>
              <small class="txt-color-muted">O elenco principal que a wiki deixar sem voz vem do tópico; se discordarem, vai para a Auditoria.</small>
            </span>
          </label>

          <!-- 2. a ação principal, a simulação ao lado; o resto em "Mais opções" -->
          <div class="d-flex flex-wrap align-center gap-sx">
            <button v-if="!rodando" class="btn-principal" type="button" :disabled="simulando" @click="iniciar()">{{ jaComecou ? 'Continuar' : 'Iniciar' }}</button>
            <button v-else class="btn-principal" type="button" @click="pausar">{{ esperando ? 'Cancelar a espera' : 'Pausar' }}</button>
            <button
              v-if="!simulando"
              class="btn-secundario"
              type="button"
              :disabled="rodando"
              :title="`As próximas ${PAGINAS_DA_SIMULACAO} páginas pela importação de verdade, sem gravar nada: quanto o lote gastaria`"
              @click="simular"
            >Simular</button>
            <button v-else class="btn-secundario" type="button" @click="pararSimulacao">Parar a simulação</button>
          </div>

          <details class="mais-opcoes">
            <summary class="cursor-pointer">Mais opções</summary>
            <div class="d-grid gap-default m-t-default">
              <div class="d-flex flex-wrap gap-sx">
                <button v-if="!rodando" class="btn-secundario" type="button" :title="`Espera a franquia grátis do dia renovar (${renova}) e começa sozinho`" @click="iniciar({ madrugada: true })">Começar de madrugada</button>
                <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
                <button class="btn-secundario" type="button" :disabled="rodando || buscandoErros" title="Tenta de novo as páginas que deram erro (lista da Auditoria)" @click="refazerErros">
                  {{ buscandoErros ? 'Buscando…' : 'Refazer os erros' }}
                </button>
              </div>
              <div v-if="!categoriaAtual.novidades && !categoriaAtual.todas" class="inicio d-flex gap-sx">
                <input v-model="tituloInicio" class="campo" type="text" :disabled="rodando" placeholder="Começar a partir do título (ex.: Jurassic Park)" @keydown.enter.prevent="usarTitulo" />
                <button class="btn-secundario" type="button" :disabled="rodando || !tituloInicio.trim()" @click="usarTitulo">Usar</button>
              </div>
              <p class="dica m-0">
                {{ numero(totalVistas) }} páginas recentes lembradas neste navegador (até {{ numero(LIMITE_VISTAS) }}); as já importadas são puladas pelo banco.
                <button v-if="totalVistas" class="link" type="button" :disabled="rodando" @click="esquecerVistas">Esquecer</button>
              </p>
              <p class="dica m-0">O progresso fica salvo neste navegador e no banco: dá para pausar, fechar a aba e continuar depois.</p>
            </div>
          </details>
        </section>

        <!-- 3. agora: só o que importa no momento (o uso do dia já está no topo de todo o admin) -->
        <section v-if="temAgora" class="cartao d-grid gap-sx" aria-labelledby="lote-agora">
          <h3 id="lote-agora" class="section-kicker m-0">Agora</h3>
          <CaixaAviso v-if="pausadoPeloLimite" tipo="atencao" titulo="Pausado pelo limite do dia">
            {{ mil(gravacoes) }} gravações hoje (o lote para em {{ mil(limite) }}). Continua sozinho depois das {{ renova }}.
          </CaixaAviso>
          <p v-if="atual" class="atual m-0">
            <span v-if="rodando" class="giro" aria-hidden="true"></span>
            {{ rodando ? `Processando: ${atual}` : atual }}
          </p>
          <p v-if="rodando" class="dica m-0">Deixe esta aba aberta{{ esperando ? ' e o computador acordado (sem suspender)' : '' }}. Dá para usar outras abas.</p>
          <p v-if="!rodando && (estado.ultima || estado.aPartirDe)" class="dica m-0">
            <template v-if="estado.aPartirDe">Vai começar em <b>{{ estado.aPartirDe }}</b>.</template>
            <template v-else>Parou em <b>{{ estado.ultima }}</b>.</template>
            <template v-if="retomadoDoBanco"> (progresso recuperado do banco)</template>
          </p>
          <Carregando v-if="simulando" :texto="progressoSimulacao || 'Simulando…'" />
          <CaixaAviso v-else-if="simulacao" tipo="info" :titulo="`Simulação: ${numero(simulacao.paginas)} ${simulacao.paginas === 1 ? 'página' : 'páginas'} (nada foi gravado)`">
            <template v-if="!simulacao.paginas">Nenhuma página nova na frente do lote.</template>
            <template v-else>
              <div class="numeros-simulacao d-flex flex-wrap gap-default m-t-sx">
                <div><strong>{{ numero(simulacao.importariam) }}</strong><span>importariam</span></div>
                <div><strong>{{ numero(simulacao.gravacoes) }}</strong><span>documentos</span></div>
                <div><strong>{{ numero(simulacao.dubladores) }}</strong><span>dubladores</span></div>
                <div><strong>≈ {{ numero(simulacao.custo) }}</strong><span>na franquia</span></div>
                <div><strong>≈ {{ numero(simulacao.porPagina, 1) }}</strong><span>por página</span></div>
              </div>
              <p class="m-t-default m-b-0">
                <template v-if="simulacao.passouDaPausa">Hoje o lote já está pausado pelo limite: começa depois das {{ renova }}.</template>
                <template v-else-if="simulacao.cabemHoje !== null">Até a pausa de hoje cabem ≈ {{ numero(simulacao.cabemHoje) }} páginas.</template>
              </p>
              <small class="d-block m-t-sx txt-color-muted">{{ porColecao }}<template v-if="completarDublanet"> · sem o complemento do DubLanet</template></small>
              <small v-for="e in simulacao.erros" :key="e" class="d-block txt-color-muted">Erro: {{ e }}</small>
            </template>
          </CaixaAviso>
        </section>

        <!-- 4. o resultado -->
        <NumerosDoLote :totais="estado.totais" />
        <RegistroDoLote :registro="registro" />
      </template>

      <!-- as obras já importadas: em qual dublagem cada voz está (components/admin/CompletarVersoes.vue) -->
      <CompletarVersoes v-else-if="aba === 'versoes'" />
      <!-- as que ficaram só com a wiki quando o DubLanet estava fora (components/admin/CompletarComDublanet.vue) -->
      <CompletarComDublanet v-else-if="aba === 'dublanet'" />
      <!-- a fila do lote automático do DubLanet, à mão (components/admin/LoteDublanetManual.vue) -->
      <LoteDublanetManual v-else-if="aba === 'lote-dublanet'" />
      <!-- o nome brasileiro dos personagens das obras já importadas (components/admin/NomesPersonagens.vue) -->
      <NomesPersonagens v-else-if="aba === 'nomes'" />
    </div>
    <!-- só no computador: o resumo da página, seguindo a rolagem -->
    <ResumoDoLote :estado="estado" :categoria="categoriaAtual" :rodando="rodando" :esperando="esperando" />
  </div>
</template>

<style scoped>
.categoria { max-width: 400px; }
.inicio .campo { flex: 1; min-width: 0; }
/* no celular, o campo com a largura toda e o "Usar" embaixo (lado a lado o campo ficava espremido) */
@media (max-width: 560px) { .inicio { flex-direction: column; } }
.opcao { align-items: flex-start; cursor: pointer; }
.opcao input { margin-top: 4px; }
/* "Mais opções": o que se usa pouco fica fechado (antes, 5 botões do mesmo tamanho na mesma linha) */
.mais-opcoes { padding-top: 16px; border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.mais-opcoes summary { color: var(--muted); font-size: 0.8125rem; }
.mais-opcoes[open] summary { color: var(--cream); }
.numeros-simulacao div { display: grid; }
/* o "Esquecer" no meio da dica (o estilo do admin.css vale só dentro de .memoria) */
.dica .link {
  padding: 0; border: 0; background: none; color: var(--gold); font: inherit;
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
}
.dica .link:disabled { opacity: 0.5; cursor: default; }
.numeros-simulacao strong { font-size: 1.125rem; }
.numeros-simulacao span { color: var(--muted); font-size: 0.75rem; }
</style>
