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
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import { PAGINAS_DA_SIMULACAO } from '@/utils/simulacaoLote'
import NumerosDoLote from '@/components/admin/NumerosDoLote.vue'
import RegistroDoLote from '@/components/admin/RegistroDoLote.vue'
import CompletarVersoes from '@/components/admin/CompletarVersoes.vue'
import CompletarComDublanet from '@/components/admin/CompletarComDublanet.vue'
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
    <div class="lote">
    <section class="cartao">
      <h2>Categoria da wiki</h2>
      <p class="texto">
        O app percorre as páginas da categoria, encontra cada título no TMDB e importa só o que for seguro:
        atores do elenco que ainda não têm dublador. Títulos que já têm dublagem não são tocados.
        O progresso fica salvo: dá para pausar, fechar a aba e continuar depois.
      </p>
      <CampoSelect v-model="categoriaEscolhida" :opcoes="opcoesCategorias" rotulo="Categoria" :desativado="rodando" class="categoria" />

      <p v-if="categoriaAtual.todas" class="dica m-t-default">
        Percorre as páginas das "Dublagens dos anos …" (toda produção dublada tem) e importa as que ainda não estão no app, sem os jogos:
        pega os filmes e séries que a wiki não pôs em nenhuma categoria acima. As já importadas são puladas pelo banco.
      </p>
      <p v-if="categoriaAtual.novidades" class="dica m-t-default">
        Lê as páginas de filmes e séries criadas ou editadas na wiki desde <b>{{ desdeNovidades }}</b> e importa as que ainda não estão no app.
        As já importadas que mudaram ficam na Auditoria → "Páginas que mudaram na wiki". Rode uma vez por semana: a wiki guarda as mudanças por uns 90 dias.
      </p>
      <!-- o complemento do DubLanet (services/importacaoEmLote.js): só os atores que a wiki deixou sem voz -->
      <label class="d-flex align-center gap-sx m-t-default dica">
        <input v-model="completarDublanet" type="checkbox" :disabled="rodando" />
        <span><b>Completar com o DubLanet</b>: depois da wiki, os atores do elenco principal ainda sem voz vêm do tópico do DubLanet (nada da wiki é trocado; quando os dois discordam, vai para a Auditoria).</span>
      </label>
      <div class="acoes">
        <button v-if="!rodando" class="btn-principal" type="button" @click="iniciar()">
          {{ jaComecou ? 'Continuar' : 'Iniciar' }}
        </button>
        <button v-else class="btn-principal" type="button" @click="pausar">{{ esperando ? 'Cancelar a espera' : 'Pausar' }}</button>
        <button v-if="!rodando" class="btn-secundario" type="button" :title="`Espera a franquia grátis do dia renovar (${renova}) e começa sozinho`" @click="iniciar({ madrugada: true })">
          Começar de madrugada
        </button>
        <button
          v-if="!simulando"
          class="btn-secundario"
          type="button"
          :disabled="rodando"
          :title="`As próximas ${PAGINAS_DA_SIMULACAO} páginas pela importação de verdade, sem gravar nada: quanto o lote gastaria`"
          @click="simular"
        >Simular</button>
        <button v-else class="btn-secundario" type="button" @click="pararSimulacao">Parar a simulação</button>
        <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || buscandoErros" title="Tenta de novo as páginas que deram erro (lista da Auditoria)" @click="refazerErros">
          {{ buscandoErros ? 'Buscando…' : 'Refazer os erros' }}
        </button>
      </div>
      <Carregando v-if="simulando" class="m-t-default" :texto="progressoSimulacao || 'Simulando…'" />
      <CaixaAviso v-else-if="simulacao" class="m-t-default" tipo="info" :titulo="`Simulação: ${numero(simulacao.paginas)} ${simulacao.paginas === 1 ? 'página' : 'páginas'} (nada foi gravado)`">
        <template v-if="!simulacao.paginas">Nenhuma página nova na frente do lote.</template>
        <template v-else>
          {{ numero(simulacao.importariam) }} {{ simulacao.importariam === 1 ? 'importaria' : 'importariam' }};
          gravaria <b>{{ numero(simulacao.gravacoes) }}</b> {{ simulacao.gravacoes === 1 ? 'documento' : 'documentos' }}
          ({{ numero(simulacao.dubladores) }} {{ simulacao.dubladores === 1 ? 'dublador' : 'dubladores' }}),
          ≈ <b>{{ numero(simulacao.custo) }}</b> na franquia com o espelho do servidor — ≈ {{ numero(simulacao.porPagina, 1) }} por página.
          <template v-if="simulacao.cabemHoje !== null">
            <template v-if="simulacao.passouDaPausa"> Hoje o lote já está pausado pelo limite: começa depois das {{ renova }}.</template>
            <template v-else> Até a pausa de hoje cabem ≈ {{ numero(simulacao.cabemHoje) }} páginas.</template>
          </template>
          <small class="d-block m-t-sx txt-color-muted">{{ porColecao }}<template v-if="completarDublanet"> · sem o complemento do DubLanet</template></small>
          <small v-for="e in simulacao.erros" :key="e" class="d-block txt-color-muted">Erro: {{ e }}</small>
        </template>
      </CaixaAviso>
      <p class="memoria">
        Gravações hoje no projeto: {{ mil(gravacoes) }} de {{ mil(limite) }} (todas as fontes, pelo Cloud Monitoring; a franquia grátis renova às {{ renova }}). Perto do limite, pausa e continua sozinho depois.
      </p>
      <p class="memoria">
        {{ totalVistas }} páginas recentes lembradas neste navegador (até {{ LIMITE_VISTAS }}); as já importadas são puladas pelo banco.
        <button v-if="totalVistas" class="link" type="button" :disabled="rodando" @click="esquecerVistas">Esquecer</button>
      </p>
      <p v-if="estado.ultima || estado.aPartirDe" class="memoria">
        <template v-if="estado.aPartirDe">Vai começar em <b>{{ estado.aPartirDe }}</b>.</template>
        <template v-else>Parou em <b>{{ estado.ultima }}</b>.</template>
        <template v-if="retomadoDoBanco"> (progresso recuperado do banco)</template>
      </p>
      <div v-if="!categoriaAtual.novidades && !categoriaAtual.todas" class="inicio d-flex gap-sx m-t-sx">
        <input
          v-model="tituloInicio"
          class="campo"
          type="text"
          :disabled="rodando"
          placeholder="Começar a partir do título (ex.: Jurassic Park)"
          @keydown.enter.prevent="usarTitulo"
        />
        <button class="btn-secundario" type="button" :disabled="rodando || !tituloInicio.trim()" @click="usarTitulo">Usar</button>
      </div>
      <p v-if="atual" class="atual">
        <span v-if="rodando" class="giro" aria-hidden="true"></span>
        {{ rodando ? `Processando: ${atual}` : atual }}
      </p>
      <p v-if="rodando" class="dica">Deixe esta aba aberta{{ esperando ? ' e o computador acordado (sem suspender)' : '' }}. Dá para usar outras abas enquanto isso.</p>
    </section>

    <NumerosDoLote :totais="estado.totais" />
    <RegistroDoLote :registro="registro" />

    <!-- as obras já importadas: em qual dublagem cada voz está (components/admin/CompletarVersoes.vue) -->
    <CompletarVersoes />
    <!-- as que ficaram só com a wiki quando o DubLanet estava fora (components/admin/CompletarComDublanet.vue) -->
    <CompletarComDublanet />

    <!-- o nome brasileiro dos personagens das obras já importadas (components/admin/NomesPersonagens.vue) -->
    <NomesPersonagens />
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
</style>
