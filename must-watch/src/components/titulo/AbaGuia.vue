<script setup>
/* Aba Guia de pais: classificação indicativa, o que significa e o que o título contém. */
import { SIGNIFICADO_CLASSIFICACAO, iconeDescritor } from '@/utils/classificacao'

defineProps({
  classificacao: { type: Object, default: null }, // { codigo, pais, descritores }
  imdb: { type: String, default: '' },
})
</script>

<template>
  <section class="painel guia">
    <template v-if="classificacao">
      <div class="guia-selo">{{ classificacao.codigo }}</div>
      <p v-if="SIGNIFICADO_CLASSIFICACAO[classificacao.codigo]" class="guia-significado">
        {{ SIGNIFICADO_CLASSIFICACAO[classificacao.codigo] }}
      </p>
      <p v-if="classificacao.pais === 'US'" class="guia-pais">
        Classificação americana — a brasileira não foi encontrada.
      </p>
      <template v-if="classificacao.descritores?.length">
        <p class="guia-subtitulo">Contém:</p>
        <div class="guia-cards">
          <div v-for="d in classificacao.descritores" :key="d" class="guia-card">
            <span class="icone">{{ iconeDescritor(d) }}</span>
            <span>{{ d }}</span>
          </div>
        </div>
      </template>
    </template>
    <p v-else class="vazio">Classificação indicativa não disponível.</p>
    <a
      v-if="imdb"
      class="btn secondary radius-md medium guia-link"
      :href="`https://www.imdb.com/title/${imdb}/parentalguide`"
      target="_blank"
      rel="noopener"
    >
      Guia completo no IMDb
    </a>
  </section>
</template>

<style scoped>
.vazio { margin: 12px 0 0; }
.guia { text-align: center; }
.guia-selo {
  display: inline-grid;
  place-items: center;
  min-width: 56px;
  height: 56px;
  padding: 0 10px;
  border-radius: 14px;
  border: 2px solid var(--gold);
  color: var(--gold);
  font-family: var(--display);
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 12px;
}
.guia-significado { font-size: 14px; font-weight: 600; margin: 0 0 6px; }
.guia-pais { color: var(--muted); font-size: 11px; margin: 0; }
.guia-subtitulo { margin: 18px 0 10px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.guia-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.guia-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.04);
  border: 1px solid rgba(244, 237, 224, 0.08);
  text-align: left;
  font-size: 12px;
  font-weight: 600;
}
.guia-card .icone { font-size: 20px; }
.guia-link { display: inline-flex; margin-top: 18px; }
</style>
