<script setup>
/*
 * Topo da vitrine: pôsteres em alta rolando ao fundo (os dublados primeiro; o mesmo fundo da tela
 * de entrar, FundoPosteres), que se dissolvem no conteúdo embaixo; a frase do app, os dois
 * caminhos para o beta e atalhos para as páginas abertas.
 */
import { RouterLink } from 'vue-router'
import FundoPosteres from '@/components/app/FundoPosteres.vue'
import { PAGINAS_ABERTAS, SUBTITULO_VITRINE, TITULO_VITRINE } from '@/utils/vitrine'

defineProps({ fundo: { type: Array, default: () => [] } })
</script>

<template>
  <section class="hero-vitrine d-grid align-center">
    <FundoPosteres :posteres="fundo" :fixo="false" />
    <div class="conteudo d-grid gap-default justify-center txt-align-center p-i-default">
      <span class="selo m-auto radius-pilula">Beta fechado</span>
      <h1 class="m-0">{{ TITULO_VITRINE }}</h1>
      <p class="m-0 texto">{{ SUBTITULO_VITRINE }}</p>
      <div class="d-flex flex-wrap justify-center gap-sx m-t-sx">
        <RouterLink class="btn primary radius-md medium" :to="{ name: 'entrar', query: { lista: '1' } }">Pedir convite</RouterLink>
        <RouterLink class="btn contorno radius-md medium" :to="{ name: 'entrar' }">Já tenho convite</RouterLink>
      </div>
      <nav class="d-flex flex-wrap justify-center gap-sx m-t-sx" aria-label="Explore sem conta">
        <RouterLink v-for="p in PAGINAS_ABERTAS" :key="p.para" :to="p.para" class="tag-credito link alvo-toque">{{ p.rotulo }}</RouterLink>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.hero-vitrine {
  position: relative; overflow: hidden; min-height: min(680px, 92vh); padding: 120px 0 64px;
}
.conteudo { position: relative; z-index: 1; max-width: 720px; margin: 0 auto; align-content: center; }
.selo {
  padding: 4px 16px; border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(32px, 6vw, 56px); line-height: 1.05; letter-spacing: -0.02em; }
/* sombra leve: o fundo agora é mais claro e colorido */
h1, .texto { text-shadow: 0 2px 24px rgba(0, 0, 0, 0.6); }
.texto { color: rgba(246, 239, 221, 0.88); font-size: clamp(15px, 2vw, 18px); line-height: 1.6; }
</style>
