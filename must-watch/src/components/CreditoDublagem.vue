<script setup>
/*
 * Crédito dos dados de dublagem + aviso de que podem ter erros. Quem creditar: utils/creditoDublagem.js
 *   (a fonte da obra com o link exato, as que completaram as vozes e, nas páginas gerais, todas).
 * Só a Dublagem Wiki leva a licença (CC BY-SA); DubLanet e AniList levam o link.
 * "Sobre os dados" leva à seção da página Sobre (/sobre#dados; a rolagem até a âncora: router/rolagem.js).
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { fontesDoCredito } from '@/utils/creditoDublagem'

const props = defineProps({
  url: { type: String, default: '' },  // página de origem (dublagens/{obra}.fonte.url) ou da wiki do estúdio
  nome: { type: String, default: '' }, // nome da fonte da obra (dublagens/{obra}.fonte.nome)
  origens: { type: Array, default: () => [] }, // origem de cada dublador da lista ('wiki', 'dublanet', 'anilist'…)
})
const fontes = computed(() => fontesDoCredito(props))
const separador = (i) => (i === 0 ? '' : i === fontes.value.length - 1 ? ' e ' : ', ')
</script>

<template>
  <p class="credito-dublagem txt-color-muted">
    Dados de dublagem
    <template v-for="(f, i) in fontes" :key="f.id">{{ separador(i) }}{{ f.artigo }}
      <a :href="f.url" target="_blank" rel="noopener">{{ f.nome }}</a><template v-if="f.licenca">
        (<a :href="f.licenca.url" target="_blank" rel="noopener license">{{ f.licenca.nome }}</a>)</template></template>,
    feitos por fãs. Pode haver erros ou informações incompletas.
    <RouterLink :to="{ name: 'sobre', hash: '#dados' }">Sobre os dados</RouterLink>
  </p>
</template>

<style scoped>
.credito-dublagem {
  margin: 16px 0 0; font-family: var(--ui); font-size: var(--texto-min); line-height: 1.5; text-align: center;
}
.credito-dublagem a { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
.credito-dublagem a:hover { color: var(--gold); }
</style>
