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
 */
import { computed, ref } from 'vue'
import NumerosDoLote from '@/components/admin/NumerosDoLote.vue'
import RegistroDoLote from '@/components/admin/RegistroDoLote.vue'
import CompletarVersoes from '@/components/admin/CompletarVersoes.vue'
import ResumoDoLote from '@/components/admin/ResumoDoLote.vue'
import NomesPersonagens from '@/components/admin/NomesPersonagens.vue'
import { useImportacaoLote } from '@/composables/useImportacaoLote'
import { CATEGORIAS, LIMITE_VISTAS } from '@/utils/importacaoLote'
import { proximaRenovacao } from '@/utils/franquiaDiaria'
import { dataHora, hora } from '@/utils/datas'
import { desdeAtual } from '@/services/novidadesWiki'
import { numero } from '@/utils/numeros'

const {
  estado, registro, rodando, esperando, gravacoes, limite, atual, retomadoDoBanco, buscandoErros, jaComecou, totalVistas, categoriaAtual, completarDublanet,
  iniciar, pausar, trocarCategoria, recomecar, esquecerVistas, refazerErros, comecarAPartirDe,
} = useImportacaoLote()

const mil = (n) => `${numero(n / 1000, 1)} mil`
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
  <div class="lote-com-resumo">
    <div class="lote">
    <section class="cartao">
      <h2>Categoria da wiki</h2>
      <p class="texto">
        O app percorre as páginas da categoria, encontra cada título no TMDB e importa só o que for seguro:
        atores do elenco que ainda não têm dublador. Títulos que já têm dublagem não são tocados.
        O progresso fica salvo: dá para pausar, fechar a aba e continuar depois.
      </p>
      <div class="d-flex flex-wrap gap-sx">
        <button
          v-for="c in CATEGORIAS"
          :key="c.nome"
          class="chip"
          :class="{ ativa: estado.categoria === c.nome }"
          type="button"
          :disabled="rodando"
          @click="trocarCategoria(c.nome)"
        >{{ c.nome }}</button>
      </div>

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
        <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || buscandoErros" title="Tenta de novo as páginas que deram erro (lista da Auditoria)" @click="refazerErros">
          {{ buscandoErros ? 'Buscando…' : 'Refazer os erros' }}
        </button>
      </div>
      <p class="memoria">
        Gravações hoje: ~{{ mil(gravacoes) }} de {{ mil(limite) }} (a franquia grátis renova às {{ renova }}). Perto do limite, pausa e continua sozinho depois.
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
      <div v-if="!categoriaAtual.novidades" class="inicio d-flex gap-sx m-t-sx">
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

    <!-- o nome brasileiro dos personagens das obras já importadas (components/admin/NomesPersonagens.vue) -->
    <NomesPersonagens />
    </div>
    <!-- só no computador: o resumo da página, seguindo a rolagem -->
    <ResumoDoLote class="lado" :estado="estado" :categoria="categoriaAtual" :rodando="rodando" :esperando="esperando" />
  </div>
</template>

<style scoped>
.chip {
  padding: 8px 16px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.03); color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; cursor: pointer;
}
.chip.ativa { color: var(--cream); border-color: rgba(var(--selecao-rgb), 0.5); background: rgba(var(--selecao-rgb), 0.1); }
.chip:disabled { cursor: default; }
.inicio .campo { flex: 1; min-width: 0; }
/* no celular, o campo com a largura toda e o "Usar" embaixo (lado a lado o campo ficava espremido) */
@media (max-width: 560px) { .inicio { flex-direction: column; } }
/* o resumo ao lado só cabe na tela larga; antes disso, some (a página já mostra tudo em sequência) */
.lote-com-resumo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; align-items: start; }
.lado { display: none; }
@media (min-width: 1440px) {
  .lote-com-resumo { grid-template-columns: minmax(0, 1100px) 320px; }
  .lado { display: grid; }
}
</style>
