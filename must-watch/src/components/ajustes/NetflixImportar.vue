<script setup>
/*
 * Cartão "Netflix" em Perfil → Conta (e nas boas-vindas): importa o histórico "O que foi
 * assistido" da Netflix — filmes e os episódios das séries, com a data. O trabalho é do
 * composables/useImportarNetflix.js; as regras, de utils/netflix.js.
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useImportarNetflix } from '@/composables/useImportarNetflix'
import { plural } from '@/utils/midia'

const { etapa, progresso, resultado, erro, ocupado, importar, cancelar } = useImportarNetflix()

const seletor = ref(null)
const verNaoAchados = ref(false)

function aoEscolher(evento) {
  const [arquivo] = evento.target.files || []
  evento.target.value = '' // escolher o mesmo arquivo de novo também dispara
  verNaoAchados.value = false
  importar(arquivo)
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
    r.filmes && plural(r.filmes, 'filme novo', 'filmes novos'),
    r.series && plural(r.series, 'série nova', 'séries novas'),
    r.episodios && plural(r.episodios, 'episódio marcado', 'episódios marcados'),
    r.jaTinha && `${plural(r.jaTinha, 'já estava', 'já estavam')} no histórico`,
  ].filter(Boolean).join(' · ') || 'Nada novo para importar'
})
</script>

<template>
  <CartaoAjuste
    titulo="Netflix"
    :selo="etapa === 'pronto' ? 'Importado' : ''"
    :ligado="etapa === 'pronto'"
    descricao="Traz o que você assistiu na Netflix: os filmes e os episódios das séries, com a data."
  >
    <template #icone><IconeApp nome="importar" /></template>

    <template #acao>
      <button v-if="etapa === 'procurando'" class="btn contorno smaller" type="button" @click="cancelar">Cancelar</button>
      <button v-else class="btn contorno smaller" type="button" :disabled="ocupado" @click="seletor?.click()">
        {{ etapa === 'pronto' ? 'Importar outro' : 'Importar' }}
      </button>
    </template>

    <input ref="seletor" class="d-none" type="file" accept=".csv,text/csv" @change="aoEscolher" />

    <p v-if="etapa === 'parado'" class="aj-nota">
      No navegador, em <strong>netflix.com/account → Perfis →</strong> o seu perfil <strong>→ O que foi assistido → Baixar todos</strong>.
      Envie aqui o arquivo .csv (um por perfil). O que você já tem no app fica como está.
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
      <ul v-if="verNaoAchados" class="nao-achados aj-nota p-l-default">
        <li v-for="(n, i) in resultado.naoAchados" :key="`${n}-${i}`">{{ n }}</li>
      </ul>
    </template>

    <p v-if="etapa === 'erro'" class="aj-erro">{{ erro }}</p>
  </CartaoAjuste>
</template>

<style scoped>
.barra-importacao { height: 8px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.barra-importacao span { display: block; height: 100%; background: var(--gold); transition: width 0.3s ease; }
.nao-achados { margin: 0; max-height: 200px; overflow-y: auto; }
</style>
