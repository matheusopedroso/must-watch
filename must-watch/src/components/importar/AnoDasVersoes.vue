<script setup>
/*
 * O ano da dublagem na prévia do "Importar dublagem" (22/12/2026): as versões que a obra vai ter (as cadastradas e
 * as que as fontes trazem), com o ano de cada uma; nas que vêm sem, um campo para digitar. O ano entra na ficha e
 * no índice de quem é importado (utils/anoDasVersoes.js). Só mostra e avisa: quem guarda é a prévia.
 */
import { ROTULO_DA_FONTE } from '@/utils/previaUnica'
import { anoValido } from '@/utils/anoDasVersoes'

defineProps({
  versoes: { type: Array, default: () => [] }, // [{ chave, estudio, ano, de }] (usePreviaDaImportacao → versoes)
})
const anos = defineModel('anos', { type: Object, default: () => ({}) })
const origem = (de) => (de === 'cadastrada' ? 'cadastrada' : de === 'nova' ? '' : ROTULO_DA_FONTE[de] || de)
const digitar = (chave, valor) => { anos.value = { ...anos.value, [chave]: String(valor || '').replace(/\D/g, '').slice(0, 4) } }
const invalido = (chave) => Boolean(anos.value[chave]) && String(anos.value[chave]).length === 4 && !anoValido(anos.value[chave])
</script>

<template>
  <div v-if="versoes.length" class="anos-versoes d-grid gap-sx m-t-default">
    <span class="rotulo-caps txt-color-muted">{{ versoes.length > 1 ? 'Versões da dublagem' : 'Ano da dublagem' }}</span>
    <div v-for="v in versoes" :key="v.chave" class="versao d-flex flex-wrap align-center gap-sx txt-size-smaller">
      <strong>{{ v.estudio || (v.de === 'nova' ? 'Dublagem' : 'Sem estúdio') }}</strong>
      <span v-if="origem(v.de)" class="txt-color-muted txt-size-sx">{{ origem(v.de) }}</span>
      <span v-if="v.ano" class="txt-color-muted">· {{ v.ano }}</span>
      <label v-else class="d-inline-flex align-center gap-sx">
        <span class="txt-color-muted">· ano</span>
        <input
          class="campo ano"
          :class="{ invalido: invalido(v.chave) }"
          inputmode="numeric"
          maxlength="4"
          placeholder="ex.: 2005"
          :aria-label="`Ano da dublagem${v.estudio ? ` (${v.estudio})` : ''}`"
          :value="anos[v.chave] || ''"
          @input="digitar(v.chave, $event.target.value)"
        />
      </label>
    </div>
    <small class="txt-color-muted txt-size-sx">O ano da dublagem (não o do lançamento): numa redublagem, ele aparece no "Mais recente" de quem dublou.</small>
  </div>
</template>

<style scoped>
.ano { width: 96px; padding: 4px 8px; }
.invalido { border-color: rgba(var(--alerta-erro-rgb), 0.8); }
</style>
