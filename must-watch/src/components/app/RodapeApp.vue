<script setup>
/*
 * O rodapé de todas as telas (App.vue): de onde vêm os dados, o link para o Sobre e, para quem
 * ainda não instalou, "Instalar o app" — que leva ao guia de instalar (/instalar), com o passo a
 * passo do navegador de quem abriu. Antes os créditos ficavam escondidos em Perfil → App.
 */
import { RouterLink } from 'vue-router'
import { EMAIL_CONTATO, mailtoContato } from '@/utils/dominio'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'

const instalacao = useInstalacaoStore()
const ui = useUiStore()
</script>

<template>
  <footer class="rodape-app d-grid gap-sx">
    <p>
      Dados de filmes e séries: TMDB · Dublagem:
      <a class="alvo-toque-texto" href="https://dublagem.fandom.com/" target="_blank" rel="noopener">Dublagem Wiki</a>
      (CC BY-SA, pode conter erros) · Histórico: Trakt
    </p>
    <p class="d-flex justify-center flex-wrap gap-sx">
      <RouterLink class="alvo-toque-texto" :to="{ name: 'sobre' }">Sobre o Must Watch e créditos</RouterLink>
      <span aria-hidden="true">·</span>
      <button class="alvo-toque-texto" type="button" @click="ui.abrirRelato()">Reportar um problema</button>
      <span aria-hidden="true">·</span>
      <a class="alvo-toque-texto" :href="mailtoContato('Contato pelo Must Watch')" :title="EMAIL_CONTATO">Contato</a>
      <template v-if="instalacao.modo">
        <span aria-hidden="true">·</span>
        <RouterLink class="alvo-toque-texto" :to="{ name: 'instalar' }">Instalar o app</RouterLink>
      </template>
    </p>
  </footer>
</template>

<style scoped>
.rodape-app {
  width: min(700px, calc(100% - 32px));
  margin: 32px auto 0;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
}
.rodape-app p { margin: 0; }
.rodape-app a,
.rodape-app button {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.rodape-app a:hover,
.rodape-app button:hover { color: var(--gold); }
</style>
