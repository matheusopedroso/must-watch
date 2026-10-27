<script setup>
/*
 * Campo de busca das listas (lupa + limpar). Uso: <BuscaLista v-model="busca" placeholder="..." />
 * :aproximado (useListaPesquisavel → aproximado): nada exato, a lista mostra nomes parecidos — avisa.
 */
import IconeApp from '@/components/IconeApp.vue'
const busca = defineModel({ type: String, default: '' })
defineProps({
  placeholder: { type: String, default: 'Buscar' },
  rotulo: { type: String, default: '' },
  aproximado: { type: Boolean, default: false },
})
</script>

<template>
  <!-- um elemento só por fora: a classe que a tela passar continua caindo no componente -->
  <div class="busca-lista-bloco">
  <label class="busca-lista">
    <IconeApp nome="lupa" />
    <input v-model="busca" type="search" :placeholder="placeholder" :aria-label="rotulo || placeholder" autocomplete="off" />
    <button v-if="busca" class="limpar" type="button" aria-label="Limpar busca" @click="busca = ''">×</button>
  </label>
  <p v-if="aproximado && busca" class="parecidos m-0 m-b-default p-i-default txt-color-muted" role="status">Nada exato para “{{ busca.trim() }}”: mostrando os parecidos.</p>
  </div>
</template>

<style scoped>
.busca-lista {
  display: flex; align-items: center; gap: 8px; margin: 0 0 16px; padding: 0 16px; min-height: 42px;
  border-radius: 999px; border: 1px solid rgba(var(--cream-rgb), 0.12); background: rgba(var(--cream-rgb), 0.03);
}
.busca-lista:focus-within { border-color: rgba(var(--gold-rgb), 0.5); }
svg { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
input {
  flex: 1; min-width: 0; border: 0; outline: none; background: none; color: var(--cream);
  font-family: var(--ui); font-size: 13px;
}
input::-webkit-search-cancel-button { display: none; }
.parecidos { font-size: 12px; } /* não há classe utilitária de tamanho de texto */
.limpar { border: 0; background: none; color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
</style>
