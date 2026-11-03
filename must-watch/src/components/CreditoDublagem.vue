<script setup>
/*
 * Crédito dos dados de dublagem (Dublagem Wiki, licença CC BY-SA) + aviso de que
 * podem ter erros. Com `url`, aponta para a página exata de onde a obra foi importada.
 */
import { WIKI_BASE, WIKI_LICENCA, WIKI_NOME } from '@/utils/fontes'

defineProps({
  url: { type: String, default: '' },  // página de origem (dublagens/{obra}.fonte.url)
})
</script>

<template>
  <p class="credito-dublagem">
    Dados de dublagem da
    <a :href="url || WIKI_BASE" target="_blank" rel="noopener">{{ WIKI_NOME }}</a>
    (<a :href="WIKI_LICENCA.url" target="_blank" rel="noopener license">{{ WIKI_LICENCA.nome }}</a>),
    feita por fãs. Pode haver erros ou informações incompletas.
  </p>
</template>

<style scoped>
.credito-dublagem {
  margin: 16px 0 0; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); line-height: 1.5; text-align: center;
}
.credito-dublagem a { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
.credito-dublagem a:hover { color: var(--gold); }
</style>
