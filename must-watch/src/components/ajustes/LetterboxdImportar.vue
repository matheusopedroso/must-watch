<script setup>
/*
 * Cartão "Letterboxd" em Perfil → Conta: importa os filmes vistos, com nota e data, do ZIP
 * que o Letterboxd exporta. O trabalho é do composables/useImportarLetterboxd.js.
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useImportarLetterboxd } from '@/composables/useImportarLetterboxd'
import { plural } from '@/utils/midia'
import { MAX_QUERO_VER } from '@/utils/letterboxd'

const { etapa, progresso, resultado, erro, ocupado, importar, cancelar } = useImportarLetterboxd()

const seletor = ref(null)
const verNaoAchados = ref(false)

function aoEscolher(evento) {
  const arquivos = [...(evento.target.files || [])]
  evento.target.value = '' // escolher o mesmo arquivo de novo também dispara
  verNaoAchados.value = false
  importar(arquivos)
}

const pct = computed(() => (progresso.value.total ? Math.round((progresso.value.feitos / progresso.value.total) * 100) : 0))
const textoEtapa = computed(() => ({
  lendo: 'Lendo o arquivo…',
  procurando: `Procurando no TMDB: ${progresso.value.feitos} de ${progresso.value.total}`,
  gravando: 'Salvando no seu histórico…',
}[etapa.value] || ''))

const resumo = computed(() => {
  const r = resultado.value
  if (!r) return ''
  return [
    r.novos && plural(r.novos, 'filme novo', 'filmes novos'),
    r.completados && `${plural(r.completados, 'filme', 'filmes')} com nota ou data completada`,
    r.jaTinha && `${plural(r.jaTinha, 'já estava', 'já estavam')} no histórico`,
    r.queroVer && `${plural(r.queroVer, 'filme', 'filmes')} no Quero ver`,
  ].filter(Boolean).join(' · ') || 'Nada novo para importar'
})
</script>

<template>
  <CartaoAjuste
    titulo="Letterboxd"
    :selo="etapa === 'pronto' ? 'Importado' : ''"
    :ligado="etapa === 'pronto'"
    descricao="Traz os filmes que você marcou como vistos no Letterboxd, com a sua nota e a data, e a sua watchlist para o Quero ver."
  >
    <template #icone><IconeApp nome="importar" /></template>

    <template #acao>
      <button v-if="etapa === 'procurando'" class="btn contorno smaller" type="button" @click="cancelar">Cancelar</button>
      <button v-else class="btn contorno smaller" type="button" :disabled="ocupado" @click="seletor?.click()">
        {{ etapa === 'pronto' ? 'Importar outro' : 'Importar' }}
      </button>
    </template>

    <input ref="seletor" class="d-none" type="file" accept=".zip,.csv" multiple @change="aoEscolher" />

    <p v-if="etapa === 'parado'" class="aj-nota">
      No Letterboxd: <strong>Settings → Data → Export your data</strong>. Envie aqui o ZIP baixado, sem descompactar.
      Filmes que você já tem no app só ganham a nota que faltava; da watchlist, entra no Quero ver só o que você ainda não viu.
    </p>

    <div v-if="ocupado" class="d-flex d-flex-col gap-sx">
      <p class="aj-nota" aria-live="polite">{{ textoEtapa }}</p>
      <div class="barra-importacao radius-sx" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso da importação">
        <span :style="{ width: `${etapa === 'procurando' ? pct : etapa === 'gravando' ? 100 : 0}%` }" />
      </div>
    </div>

    <template v-if="etapa === 'pronto' && resultado">
      <div class="aj-info">
        <span>{{ resumo }}</span>
        <button
          v-if="resultado.naoAchados.length"
          class="aj-link"
          type="button"
          :aria-expanded="verNaoAchados"
          @click="verNaoAchados = !verNaoAchados"
        >{{ plural(resultado.naoAchados.length, 'não achado', 'não achados') }}</button>
      </div>
      <p v-if="resultado.semVaga" class="aj-nota">
        {{ plural(resultado.semVaga, 'filme da watchlist ficou', 'filmes da watchlist ficaram') }} de fora: o Quero ver chegou a {{ MAX_QUERO_VER }} títulos.
      </p>
      <ul v-if="verNaoAchados" class="nao-achados aj-nota p-l-default">
        <li v-for="f in resultado.naoAchados" :key="`${f.nome}-${f.ano}`">{{ f.nome }}<template v-if="f.ano"> ({{ f.ano }})</template></li>
      </ul>
    </template>

    <p v-if="etapa === 'erro'" class="aj-erro">{{ erro }}</p>
  </CartaoAjuste>
</template>

<style scoped>
.barra-importacao {
  height: 8px;
  overflow: hidden;
  background: rgba(var(--cream-rgb), 0.08);
}
.barra-importacao span {
  display: block;
  height: 100%;
  background: var(--gold);
  transition: width 0.3s ease;
}
.nao-achados {
  margin: 0;
  max-height: 200px;
  overflow-y: auto;
}
</style>
