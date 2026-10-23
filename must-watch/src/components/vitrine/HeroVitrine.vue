<script setup>
/*
 * Topo da vitrine: pôsteres em alta ao fundo (os dublados primeiro), a frase do app, os dois
 * caminhos para o beta e atalhos para as páginas abertas.
 */
import { RouterLink } from 'vue-router'
import { imagem } from '@/services/tmdb/imagens'
import { PAGINAS_ABERTAS, SUBTITULO_VITRINE, TITULO_VITRINE } from '@/utils/vitrine'

defineProps({ fundo: { type: Array, default: () => [] } })
</script>

<template>
  <section class="hero-vitrine d-grid align-center">
    <div class="mosaico" aria-hidden="true">
      <img v-for="p in fundo" :key="p" v-surgir :src="imagem(p, 'm')" alt="" loading="lazy" />
    </div>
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
/* a grade de pôsteres inclinada, apagada e com o degradê por cima: dá o clima sem disputar o texto */
.mosaico {
  position: absolute; inset: -10% -10% auto; display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px;
  transform: rotate(-8deg) scale(1.15); opacity: 0.28; pointer-events: none;
}
.mosaico img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 8px; }
.hero-vitrine::after {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background:
    linear-gradient(180deg, rgba(20, 16, 10, 0.2) 0%, rgba(20, 16, 10, 0) 30%, var(--ink) 100%),
    radial-gradient(ellipse at 50% 45%, rgba(20, 16, 10, 0.6) 0%, rgba(20, 16, 10, 0.88) 70%);
}
.conteudo { position: relative; z-index: 1; max-width: 720px; margin: 0 auto; align-content: center; }
.selo {
  padding: 4px 16px; border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(32px, 6vw, 56px); line-height: 1.05; letter-spacing: -0.02em; }
.texto { color: rgba(246, 239, 221, 0.82); font-size: clamp(15px, 2vw, 18px); line-height: 1.6; }
@media (max-width: 760px) {
  .mosaico { grid-template-columns: repeat(5, 1fr); }
}
</style>
