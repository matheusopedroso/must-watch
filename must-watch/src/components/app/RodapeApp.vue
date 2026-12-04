<script setup>
/*
 * O rodapé de todas as telas (App.vue): o logo e o que é o app, "Instalar o app" (para quem ainda
 * não instalou; leva ao guia, /instalar), as redes (utils/dominio.js → REDES), três colunas de
 * links (com o "Código-fonte", que a licença AGPL pede — utils/dominio.js → REPOSITORIO) e, embaixo, o ano e os créditos dos dados (TMDB, Dublagem Wiki, Trakt) com o contato.
 * Quem não tem conta (páginas abertas de dublador, estúdio…) não vê os links das telas fechadas.
 * Largura do conteúdo do site (--largura-conteudo / --margem-lateral), como a Início.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { EMAIL_CONTATO, REDES, REPOSITORIO, mailtoContato } from '@/utils/dominio'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const instalacao = useInstalacaoStore()
const conta = useContaStore()
const ui = useUiStore()
const ano = new Date().getFullYear()

/* fechada: só com conta (o roteador mandaria o visitante para o convite) */
const COLUNAS = [
  {
    titulo: 'Navegar',
    links: [
      { rotulo: 'Início', para: '/' },
      { rotulo: 'Buscar', para: '/busca', fechada: true },
      { rotulo: 'Novidades', para: '/novidades', fechada: true },
      { rotulo: 'O que ver', para: '/o-que-ver', fechada: true },
      { rotulo: 'Listas', para: '/listas', fechada: true },
    ],
  },
  {
    titulo: 'Dublagem',
    links: [
      { rotulo: 'Dubladores', para: '/dubladores' },
      { rotulo: 'Estúdios', para: '/estudios' },
      { rotulo: 'Redublagens', para: '/redublagens' },
      { rotulo: 'Prêmios', para: '/premios' },
    ],
  },
]
const colunas = computed(() => COLUNAS
  .map((c) => ({ ...c, links: c.links.filter((l) => !l.fechada || conta.acesso) }))
  .filter((c) => c.links.length))
const redes = REDES.filter((r) => r.url)
</script>

<template>
  <footer class="rodape-app">
    <div class="rodape-miolo d-grid">
      <section class="marca-rodape d-grid gap-default">
        <RouterLink to="/" class="logo-rodape" aria-label="Must Watch — início">
          <img src="/must-watch-logo-branca.svg" alt="Must Watch" width="128" height="56" loading="lazy" />
        </RouterLink>
        <p class="frase m-0">
          Filmes e séries com a dublagem brasileira no centro: o que assistir, onde assistir e quem dubla cada personagem.
        </p>
        <div v-if="instalacao.modo || redes.length" class="d-flex flex-wrap align-center gap-sx">
          <RouterLink v-if="instalacao.modo" class="instalar d-inline-flex align-center gap-sx radius-default" :to="{ name: 'instalar' }">
            <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
            Instalar o app
          </RouterLink>
          <a
            v-for="r in redes"
            :key="r.id"
            class="rede d-grid radius-full"
            :href="r.url"
            target="_blank"
            rel="noopener"
            :aria-label="`Must Watch no ${r.nome}`"
            :title="r.nome"
          >
            <IconeApp v-if="r.icone" :nome="r.icone" />
            <template v-else>{{ r.nome.slice(0, 1) }}</template>
          </a>
        </div>
      </section>

      <nav class="colunas d-grid" aria-label="Rodapé">
        <div v-for="c in colunas" :key="c.titulo" class="d-grid gap-default align-start">
          <h2 class="coluna-titulo m-0">{{ c.titulo }}</h2>
          <RouterLink v-for="l in c.links" :key="l.para" class="link-rodape" :to="l.para">{{ l.rotulo }}</RouterLink>
        </div>
        <div class="d-grid gap-default align-start">
          <h2 class="coluna-titulo m-0">Must Watch</h2>
          <RouterLink class="link-rodape" :to="{ name: 'sobre' }">Sobre e créditos</RouterLink>
          <RouterLink class="link-rodape" :to="{ name: 'instalar' }">Instalar o app</RouterLink>
          <button class="link-rodape p-0" type="button" @click="ui.abrirRelato()">Reportar um problema</button>
          <a class="link-rodape" :href="mailtoContato('Contato pelo Must Watch')">Contato</a>
          <a v-if="REPOSITORIO" class="link-rodape" :href="REPOSITORIO" target="_blank" rel="noopener">Código-fonte (AGPL)</a>
        </div>
      </nav>
    </div>

    <div class="rodape-base d-flex flex-wrap align-center justify-between gap-default">
      <p class="m-0">© {{ ano }} Must Watch · Beta</p>
      <p class="creditos m-0">
        Dados de filmes e séries: <a href="https://www.themoviedb.org/" target="_blank" rel="noopener">TMDB</a> ·
        Dublagem: <a href="https://dublagem.fandom.com/" target="_blank" rel="noopener">Dublagem Wiki</a> (CC BY-SA, pode conter erros) ·
        Histórico: <a href="https://trakt.tv/" target="_blank" rel="noopener">Trakt</a>.
        Dúvidas? <a :href="mailtoContato('Contato pelo Must Watch')">{{ EMAIL_CONTATO }}</a>
      </p>
    </div>
  </footer>
</template>

<style scoped>
/* da largura do conteúdo do site, com uma linha fina em cima separando do resto da tela */
.rodape-app {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 64px auto 0;
  padding-top: 48px;
  border-top: 1px solid rgba(var(--cream-rgb), 0.1);
  color: var(--muted);
  font-family: var(--ui);
}
/* marca à esquerda, colunas à direita */
.rodape-miolo {
  grid-template-columns: minmax(0, 360px) auto;
  justify-content: space-between;
  gap: 48px;
}
.logo-rodape { justify-self: start; line-height: 0; }
.logo-rodape img { width: 128px; height: auto; }
.frase { max-width: 360px; color: var(--cream); font-size: 0.9375rem; line-height: 1.6; opacity: 0.85; }
.instalar {
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.18);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream);
  font-size: 0.8125rem;
  font-weight: 700;
  text-decoration: none;
  transition: border-color 0.18s, color 0.18s;
}
.instalar:hover { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.instalar svg { width: 16px; height: 16px; }
.rede {
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream);
  font-size: 0.8125rem;
  font-weight: 800;
  text-decoration: none;
}
.rede:hover { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.rede svg { width: 18px; height: 18px; }

.colunas { grid-template-columns: repeat(3, minmax(144px, auto)); gap: 48px; }
.coluna-titulo { color: var(--muted); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.link-rodape {
  justify-self: start;
  border: 0;
  background: none;
  color: var(--cream);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: color 0.18s;
}
.link-rodape:hover { color: var(--gold); }

/* linha de baixo: o ano à esquerda, os créditos dos dados e o contato à direita */
.rodape-base {
  margin-top: 48px;
  padding: 24px 0;
  border-top: 1px solid rgba(var(--cream-rgb), 0.1);
  font-size: 0.8125rem;
}
.creditos { text-align: right; line-height: 1.6; }
/* link no meio do texto: sublinhado, não só pela cor (WCAG 1.4.1) */
.rodape-base a { color: var(--cream); text-decoration: underline; text-decoration-color: rgba(var(--cream-rgb), 0.35); text-underline-offset: 3px; }
.rodape-base a:hover { color: var(--gold); }

/* tablet: a marca em cima, as colunas embaixo */
@media (max-width: 1000px) {
  .rodape-miolo { grid-template-columns: 1fr; gap: 40px; }
  .colunas { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
  .creditos { text-align: left; }
}
/* celular: duas colunas de links */
@media (max-width: 560px) {
  .rodape-app { margin-top: 48px; padding-top: 40px; }
  .colunas { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 32px 16px; }
  .link-rodape { font-size: 0.875rem; }
  .rodape-base { margin-top: 40px; }
}
</style>
