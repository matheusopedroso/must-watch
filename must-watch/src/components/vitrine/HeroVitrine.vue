<script setup>
/*
 * Topo da vitrine: pôsteres em alta rolando ao fundo (os dublados primeiro; o mesmo fundo da tela
 * de entrar, FundoPosteres), que se dissolvem no conteúdo embaixo; a frase do app, os dois
 * caminhos para o beta e atalhos para as páginas abertas.
 * Vida: os itens entram em cascata, o fim do título troca ("filmes e séries", "animes"…) e a
 * seta do pé convida a rolar. O <h1> lido pelo leitor de tela e pelo Google é o texto inteiro
 * e fixo (aria-label); quem pede menos movimento vê tudo parado.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import FundoPosteres from '@/components/app/FundoPosteres.vue'
import IconeApp from '@/components/IconeApp.vue'
import { ehRobo } from '@/utils/robo'
import { PAGINAS_ABERTAS, PALAVRAS_VITRINE, SUBTITULO_VITRINE, TITULO_VITRINE } from '@/utils/vitrine'

defineProps({ fundo: { type: Array, default: () => [] } })

const TROCA_MS = 2600
const indice = ref(0)
let relogio = 0
onMounted(() => {
  const parado = ehRobo() || matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!parado) relogio = setInterval(() => { indice.value = (indice.value + 1) % PALAVRAS_VITRINE.length }, TROCA_MS)
})
onBeforeUnmount(() => clearInterval(relogio))
</script>

<template>
  <section class="hero-vitrine d-grid align-center">
    <FundoPosteres :posteres="fundo" :fixo="false" />
    <div class="conteudo d-grid gap-default justify-center txt-align-center p-i-default">
      <span class="selo m-auto radius-pilula d-flex align-center gap-sx"><span class="ponto" aria-hidden="true"></span>Beta fechado</span>
      <h1 class="m-0" :aria-label="TITULO_VITRINE">
        <span aria-hidden="true">Quem dá voz aos seus<br />
          <span class="troca">
            <Transition name="palavra" mode="out-in">
              <span :key="indice" class="palavra">{{ PALAVRAS_VITRINE[indice] }}</span>
            </Transition>
          </span>
        </span>
      </h1>
      <p class="m-0 texto">{{ SUBTITULO_VITRINE }}</p>
      <div class="d-flex flex-wrap justify-center gap-sx m-t-sx">
        <RouterLink class="btn primary radius-md medium brilho" :to="{ name: 'entrar', query: { lista: '1' } }">Pedir convite</RouterLink>
        <RouterLink class="btn contorno radius-md medium" :to="{ name: 'entrar' }">Já tenho convite</RouterLink>
      </div>
      <nav class="d-flex flex-wrap justify-center gap-sx m-t-sx" aria-label="Explore sem conta">
        <RouterLink v-for="p in PAGINAS_ABERTAS" :key="p.para" :to="p.para" class="tag-credito link alvo-toque">{{ p.rotulo }}</RouterLink>
      </nav>
    </div>
    <a href="#o-que-faz" class="rolar d-grid" aria-label="Ver o que dá para fazer"><IconeApp nome="seta-baixo" /></a>
  </section>
</template>

<style scoped>
.hero-vitrine {
  position: relative; overflow: hidden; min-height: min(680px, 92vh); padding: 120px 0 64px;
}
.conteudo { position: relative; z-index: 1; max-width: 720px; margin: 0 auto; align-content: center; }
/* entrada em cascata: cada linha sobe um pouco depois da anterior. O título não: ele é o maior
   texto da tela (o LCP do Google) e já vem pintado no HTML; animar a opacidade dele atrasava a nota */
.conteudo > :not(h1) { animation: entra 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
.conteudo > :nth-child(2) { animation-delay: 0.08s; }
.conteudo > :nth-child(3) { animation-delay: 0.16s; }
.conteudo > :nth-child(4) { animation-delay: 0.24s; }
.conteudo > :nth-child(5) { animation-delay: 0.32s; }
@keyframes entra { from { opacity: 0; transform: translateY(16px); } }

.selo {
  padding: 4px 16px; border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold); background: rgba(var(--ink-rgb), 0.4);
  font-family: var(--ui); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
}
/* o pontinho "ao vivo" do selo: um anel que cresce e some (transform e opacity: roda na GPU) */
.ponto { position: relative; width: 8px; height: 8px; border-radius: 50%; background: var(--gold); }
.ponto::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: var(--gold); animation: pulsa 2s ease-out infinite; }
@keyframes pulsa { from { transform: scale(1); opacity: 0.6; } to { transform: scale(2.6); opacity: 0; } }

h1 { font-family: var(--display); font-size: clamp(32px, 6vw, 56px); line-height: 1.08; letter-spacing: -0.02em; }
/* o fim do título que troca: em dourado, entrando de baixo e saindo por cima */
.troca { display: inline-block; }
.palavra {
  display: inline-block; padding-bottom: 4px;
  background: linear-gradient(100deg, var(--cream) 0%, var(--gold) 70%); -webkit-background-clip: text; background-clip: text; color: transparent;
}
.palavra-enter-active, .palavra-leave-active { transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), filter 0.3s ease; }
.palavra-enter-from { opacity: 0; transform: translateY(40%); filter: blur(4px); }
.palavra-leave-to { opacity: 0; transform: translateY(-40%); filter: blur(4px); }

/* sombra leve: o fundo é claro e colorido */
h1, .texto { text-shadow: 0 2px 24px rgba(0, 0, 0, 0.6); }
.texto { color: rgba(var(--cream-rgb), 0.88); font-size: clamp(15px, 2vw, 18px); line-height: 1.6; }

/* a seta do pé: quica devagar, convidando a rolar */
.rolar {
  position: absolute; left: 50%; bottom: 24px; z-index: 1; place-items: center; width: 40px; height: 40px; margin-left: -20px;
  border-radius: 50%; border: 1px solid rgba(var(--cream-rgb), 0.18); color: var(--cream); animation: quica 2.4s ease-in-out infinite;
}
.rolar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rolar:hover { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
@keyframes quica { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(6px); } }

@media (prefers-reduced-motion: reduce) {
  .conteudo > *, .ponto::after, .rolar { animation: none; }
}
</style>
