<script setup>
/*
 * /instalar: o guia de instalar o app, com o passo a passo do navegador de quem abriu
 * (components/app/PassosInstalar.vue). É o link para mandar junto com o convite e o destino do
 * "Instalar o app" do rodapé. Aberta mesmo sem convite (meta.publica): quem chega pelo Instagram
 * cai aqui depois de "Abrir no navegador". "Outro aparelho?" mostra os passos dos outros.
 * Nada aqui consulta nada.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import PassosInstalar from '@/components/app/PassosInstalar.vue'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'
import { GUIAS_APARELHO } from '@/utils/instalacao'
import { descricaoDoAparelho } from '@/utils/navegador'
import ArteTopo from '@/components/ArteTopo.vue'

const instalacao = useInstalacaoStore()
const ui = useUiStore()

// null = este aparelho; senão, o id de GUIAS_APARELHO
const escolhido = ref(null)
const guia = computed(() => GUIAS_APARELHO.find((g) => g.id === escolhido.value) || null)
const aparelho = computed(() => descricaoDoAparelho(guia.value?.info || instalacao.navegador))
const comBotao = computed(() => instalacao.modo === 'prompt' && !guia.value)

const VANTAGENS = [
  'Abre direto da tela inicial, em tela cheia, sem a barra do navegador.',
  'Avisos de episódio novo e das vozes que você segue, no celular.',
  'Mais rápido: o que já carregou fica guardado no aparelho.',
]

async function instalar() {
  if (await instalacao.instalar()) ui.avisar('Must Watch instalado ✓')
}
</script>

<template>
  <div class="instalar d-grid gap-md m-i-auto p-b-md p-i-default">
    <!-- a arte das telas de conteúdo atrás do topo (ArteTopo) -->
    <header class="topo-instalar d-grid gap-default txt-align-center">
      <ArteTopo />
      <img class="logo m-i-auto radius-default" src="/icon-192.png" alt="" width="72" height="72" />
      <h1 class="titulo-pagina">Instale o Must Watch</h1>
      <p class="sub">Leva menos de um minuto e não ocupa quase nada de espaço.</p>
    </header>

    <section v-if="instalacao.instalado" class="cartao d-grid gap-default p-sm radius-md txt-align-center">
      <strong>Você já está no app instalado ✓</strong>
      <RouterLink class="btn primary radius-md medium m-i-auto" :to="{ name: 'home' }">Ir para o início</RouterLink>
    </section>

    <template v-else>
      <section class="cartao d-grid gap-default p-sm radius-md" aria-labelledby="instalar-aparelho">
        <p id="instalar-aparelho" class="aparelho">{{ guia ? 'Passos para' : 'Seu aparelho' }}: <b>{{ aparelho }}</b></p>
        <template v-if="comBotao">
          <button class="btn primary radius-md medium" type="button" @click="instalar">Instalar agora</button>
          <p class="nota">Se a janela não abrir, dá para instalar pelo menu:</p>
        </template>
        <PassosInstalar :info="guia?.info || null" />
      </section>

      <section class="d-grid gap-sx" aria-labelledby="instalar-outro">
        <p id="instalar-outro" class="rotulo">Outro aparelho?</p>
        <div class="d-flex flex-wrap gap-sx" role="group" aria-labelledby="instalar-outro">
          <button class="chip" :class="{ ativo: !escolhido }" :aria-pressed="!escolhido" type="button" @click="escolhido = null">Este aparelho</button>
          <button
            v-for="g in GUIAS_APARELHO"
            :key="g.id"
            class="chip"
            :class="{ ativo: escolhido === g.id }"
            :aria-pressed="escolhido === g.id"
            type="button"
            @click="escolhido = g.id"
          >{{ g.rotulo }}</button>
        </div>
      </section>
    </template>

    <section class="d-grid gap-sx" aria-labelledby="instalar-por-que">
      <p id="instalar-por-que" class="rotulo">Por que instalar</p>
      <ul class="vantagens d-grid gap-sx p-l-sm">
        <li v-for="v in VANTAGENS" :key="v">{{ v }}</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.topo-instalar { position: relative; isolation: isolate; padding: 56px 0 16px; } /* o respiro de cima fica aqui: a arte começa no topo dele */
.instalar { width: min(560px, 100%); }
.logo { display: block; filter: drop-shadow(0 8px 24px rgba(var(--gold-rgb), 0.35)); }
h1 { margin: 0; font-family: var(--display); font-size: clamp(1.75rem, 6vw, 2.25rem); }
.sub, .nota { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.5; }
.cartao { border: 1px solid rgba(var(--gold-rgb), 0.24); background: rgba(var(--cream-rgb), 0.03); }
.aparelho { margin: 0; color: var(--muted); font-size: 13px; }
.aparelho b { color: var(--cream); }
.rotulo { margin: 0; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.vantagens { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.5; }
</style>
