<script setup>
/*
 * Sobre o beta: o que é o Must Watch, como ajudar com a dublagem e de onde vêm os
 * dados (créditos exigidos pelas fontes). Página pública, boa para divulgação.
 * No padrão das telas de conteúdo: TopoPagina e os blocos em duas colunas no computador (na
 * largura da Início), uma no celular.
 */
import { RouterLink } from 'vue-router'
import { EMAIL_CONTATO, mailtoContato } from '@/utils/dominio'
import TopoPagina from '@/components/TopoPagina.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import { useContaStore } from '@/stores/conta'
import { WIKI_BASE, WIKI_LICENCA, WIKI_NOME } from '@/utils/fontes'

// quem já está no beta não precisa de um convite para entrar nele
const conta = useContaStore()

/* vêm do vite.config.js (package.json + data do build): ajuda a saber qual build
   está rodando quando alguém relata um problema */
const versao = __APP_VERSAO__
const build = __APP_BUILD__
</script>

<template>
  <!-- a tela é pública e pode ser aberta por um link solto: sem histórico, o voltar cai na Início -->
  <TopoPagina titulo="Sobre" resumo="O Must Watch e o beta" descricao="Filmes e séries com a dublagem brasileira no centro: o que é o app, como ajudar e de onde vêm os dados.">
    <template #voltar><BotaoVoltar /></template>
  </TopoPagina>

  <article class="sobre">
    <section class="bloco">
      <h2>O que é</h2>
      <p>
        O <b>Must Watch</b> é um app para descobrir filmes e séries, acompanhar o que você assiste e
        montar suas listas — com a <b>dublagem brasileira no centro</b>: em cada título dá para ver quem
        dublou cada personagem, por temporada e por estúdio, e abrir a página de cada dublador e estúdio.
      </p>
      <p>
        É um projeto pessoal e independente, em <b>beta</b>. A dublagem é aberta a todos; a conta Google
        serve para organizar o que você assiste. A base de dublagem está sendo construída aos poucos — e é
        aí que a sua ajuda faz diferença.
      </p>
    </section>

    <section class="bloco">
      <h2>Como ajudar com a dublagem</h2>
      <ol class="passos">
        <li><b>Entre com o Google</b>.</li>
        <li>Abra um título e vá até a aba <b>Elenco</b>.</li>
        <li>No cartão do ator, toque no <b>microfone com “+”</b> para sugerir o dublador ou o estúdio.</li>
        <li>Cada sugestão é <b>revisada antes de aparecer</b>. Em <b>Configurações → Ajuda</b> você acompanha o que foi aceito.</li>
      </ol>
      <p class="dica">
        Se souber, diga a fonte na observação (créditos da obra, estúdio, o próprio dublador). Isso acelera a revisão.
      </p>
    </section>

    <section class="bloco">
      <h2>De onde vêm os dados</h2>
      <ul class="fontes">
        <li>
          <b>Filmes, séries, elenco e imagens:</b>
          <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>.
          <small>Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.</small>
        </li>
        <li>
          <b>Onde assistir:</b> dados do <a href="https://www.justwatch.com/br" target="_blank" rel="noopener">JustWatch</a>, via TMDB.
        </li>
        <li>
          <b>Dublagem:</b> parte vem da <a :href="WIKI_BASE" target="_blank" rel="noopener">{{ WIKI_NOME }}</a>, feita por fãs, sob a licença
          <a :href="WIKI_LICENCA.url" target="_blank" rel="noopener">{{ WIKI_LICENCA.nome }}</a>; nos animes, parte vem do
          <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a>; o resto é cadastrado e revisado no próprio app.
          Pode haver erros ou informações incompletas.
        </li>
        <li><b>Notas do IMDb, Rotten Tomatoes e Metacritic:</b> via OMDb.</li>
        <li><b>Histórico de quem conecta:</b> <a href="https://trakt.tv" target="_blank" rel="noopener">Trakt</a>.</li>
        <li>
          <b>Clássicos grátis:</b> filmes em domínio público (no Brasil, lançados há mais de 70 anos), tocados pelo player do
          <a href="https://archive.org" target="_blank" rel="noopener">Internet Archive</a>, que hospeda os vídeos. No áudio original:
          a dublagem é uma obra à parte e não está em domínio público.
        </li>
      </ul>
    </section>

    <section class="bloco">
      <h2>Remoção ou correção</h2>
      <p>
        Se você é dublador, autor de uma foto ou responsável por algum conteúdo, use o link
        <b>“Solicitar remoção ou correção”</b> na página da pessoa, ou escreva para
        <a :href="mailtoContato('Correção no Must Watch')">{{ EMAIL_CONTATO }}</a>. Os pedidos são atendidos o quanto antes.
      </p>
    </section>

    <section class="bloco">
      <h2>Contato</h2>
      <p>
        Dubladores, estúdios, canais e imprensa: <a :href="mailtoContato('Contato pelo Must Watch')">{{ EMAIL_CONTATO }}</a>.
      </p>
    </section>

    <section class="bloco">
      <h2>Uso do beta</h2>
      <p>
        Para melhorar o app durante o beta, registramos em quais dias você abriu o Must Watch e quantos títulos e
        listas você tem. Nada disso é público nem compartilhado: serve só para entender o que funciona.
      </p>
    </section>

    <!-- os dois na mesma altura (medium): o contorno é pílula por definição, então
         radius-md nele não faz nada — o que destoava era o tamanho.
         Com acesso, nada aqui: a tela tem o menu do app (meta.menuComConta) -->
    <div v-if="!conta.acesso" class="acoes d-flex flex-wrap align-center gap-sx">
      <RouterLink class="btn-principal" :to="{ name: 'entrar' }">Entrar com Google</RouterLink>
      <RouterLink class="btn-secundario" :to="{ name: 'dubladores' }">Ver os dubladores</RouterLink>
    </div>

    <p class="versao">Must Watch {{ versao }} · build de {{ build }}</p>
  </article>
</template>

<style scoped>
/* na largura do conteúdo; os blocos fluem em duas colunas no computador (como Configurações) */
.sobre { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 56px; display: grid; gap: 16px; }
@media (min-width: 1100px) {
  .sobre { display: block; columns: 2; column-gap: 16px; }
  .sobre > .bloco { break-inside: avoid; margin-bottom: 16px; }
  .sobre > .acoes, .sobre > .versao { column-span: all; }
}
.bloco {
  padding: 24px; border-radius: 16px;
  background: rgba(var(--cream-rgb), 0.035); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
h2 { margin: 0 0 8px; font-family: var(--display); font-size: 1.25rem; }
p { margin: 0 0 8px; color: rgba(var(--cream-rgb), 0.86); font-size: 0.875rem; line-height: 1.65; }
p:last-child { margin-bottom: 0; }
b { color: var(--cream); }
a { color: var(--gold); }
.passos, .fontes { margin: 0; padding-left: 24px; display: grid; gap: 8px; color: rgba(var(--cream-rgb), 0.86); font-size: 0.875rem; line-height: 1.6; }
.fontes small { display: block; color: var(--muted); font-size: 0.75rem; }
.dica { margin-top: 16px; color: var(--muted); font-size: 0.7812rem; }
.acoes { margin-top: 8px; }
.versao { margin: 16px 0 0; color: var(--muted); font-size: 0.6875rem; letter-spacing: 0.08em; }
</style>
