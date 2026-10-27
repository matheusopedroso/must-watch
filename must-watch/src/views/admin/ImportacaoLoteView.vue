<script setup>
/*
 * Importação de dublagens em lote (admin).
 * Percorre uma categoria da Dublagem Wiki, página por página, e importa o que for seguro. O
 * progresso fica salvo neste navegador e no banco: dá para pausar, fechar a aba e continuar
 * depois de onde parou. A lógica toda está em composables/useImportacaoLote.js (motor em
 * composables/motorImportacaoLote.js, regras em utils/importacaoLote.js). Embaixo, o "Completar
 * versões pela wiki" das obras já importadas (components/admin/CompletarVersoes.vue).
 */
import { ref } from 'vue'
import NumerosDoLote from '@/components/admin/NumerosDoLote.vue'
import RegistroDoLote from '@/components/admin/RegistroDoLote.vue'
import CompletarVersoes from '@/components/admin/CompletarVersoes.vue'
import { useImportacaoLote } from '@/composables/useImportacaoLote'
import { CATEGORIAS, LIMITE_VISTAS } from '@/utils/importacaoLote'

const {
  estado, registro, rodando, atual, retomadoDoBanco, buscandoErros, jaComecou, totalVistas,
  iniciar, pausar, trocarCategoria, recomecar, esquecerVistas, refazerErros, comecarAPartirDe,
} = useImportacaoLote()

/* começar a partir de um título (ex.: depois de limpar tudo, retomar de onde parou) */
const tituloInicio = ref('')
function usarTitulo() {
  if (comecarAPartirDe(tituloInicio.value)) tituloInicio.value = ''
}
</script>

<template>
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

      <div class="acoes">
        <button v-if="!rodando" class="btn-principal" type="button" @click="iniciar">
          {{ jaComecou ? 'Continuar' : 'Iniciar' }}
        </button>
        <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || buscandoErros" title="Tenta de novo as páginas que deram erro (lista da Auditoria)" @click="refazerErros">
          {{ buscandoErros ? 'Buscando…' : 'Refazer os erros' }}
        </button>
      </div>
      <p class="memoria">
        {{ totalVistas }} páginas recentes lembradas neste navegador (até {{ LIMITE_VISTAS }}); as já importadas são puladas pelo banco.
        <button v-if="totalVistas" class="link" type="button" :disabled="rodando" @click="esquecerVistas">Esquecer</button>
      </p>
      <p v-if="estado.ultima || estado.aPartirDe" class="memoria">
        <template v-if="estado.aPartirDe">Vai começar em <b>{{ estado.aPartirDe }}</b>.</template>
        <template v-else>Parou em <b>{{ estado.ultima }}</b>.</template>
        <template v-if="retomadoDoBanco"> (progresso recuperado do banco)</template>
      </p>
      <div class="inicio d-flex gap-sx m-t-sx">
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
      <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
    </section>

    <NumerosDoLote :totais="estado.totais" />
    <RegistroDoLote :registro="registro" />

    <!-- as obras já importadas: em qual dublagem cada voz está (components/admin/CompletarVersoes.vue) -->
    <CompletarVersoes />
  </div>
</template>

<style scoped>
.chip {
  padding: 8px 16px; border-radius: 999px; border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.03); color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer;
}
.chip.ativa { color: var(--cream); border-color: rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.1); }
.chip:disabled { cursor: default; }
.inicio .campo { flex: 1; min-width: 0; }
</style>
