<script setup>
/*
 * Crédito dos dados de dublagem (Dublagem Wiki, licença CC BY-SA) + aviso de que
 * podem ter erros. Com `url`, aponta para a página exata de onde a obra foi importada.
 * AniList (utils/fichaAnilist.js): a obra que veio só dele leva o crédito dele; a que veio da wiki
 * e foi completada com ele mostra os dois (`anilist`: algum dublador da lista tem a origem 'anilist').
 */
import { computed } from 'vue'
import { WIKI_BASE, WIKI_LICENCA, WIKI_NOME } from '@/utils/fontes'
import { ANILIST_BASE, ANILIST_NOME } from '@/utils/fichaAnilist'

const props = defineProps({
  url: { type: String, default: '' },  // página de origem (dublagens/{obra}.fonte.url)
  nome: { type: String, default: '' }, // nome da fonte da obra (dublagens/{obra}.fonte.nome)
  anilist: { type: Boolean, default: false },
})
const soAnilist = computed(() => props.nome === ANILIST_NOME)
</script>

<template>
  <p class="credito-dublagem">
    <template v-if="soAnilist">
      Dados de dublagem do
      <a :href="url || ANILIST_BASE" target="_blank" rel="noopener">{{ ANILIST_NOME }}</a>,
    </template>
    <template v-else>
      Dados de dublagem da
      <a :href="url || WIKI_BASE" target="_blank" rel="noopener">{{ WIKI_NOME }}</a>
      (<a :href="WIKI_LICENCA.url" target="_blank" rel="noopener license">{{ WIKI_LICENCA.nome }}</a>)<template v-if="anilist">
        e do <a :href="ANILIST_BASE" target="_blank" rel="noopener">{{ ANILIST_NOME }}</a></template>,
    </template>
    feitos por fãs. Pode haver erros ou informações incompletas.
  </p>
</template>

<style scoped>
.credito-dublagem {
  margin: 16px 0 0; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); line-height: 1.5; text-align: center;
}
.credito-dublagem a { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
.credito-dublagem a:hover { color: var(--gold); }
</style>
