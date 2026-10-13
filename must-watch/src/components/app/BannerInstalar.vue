<script setup>
/*
 * "Instale o Must Watch": aparece sozinho, alguns segundos depois de abrir o app, para quem ainda
 * não instalou (antes isso ficava escondido em Perfil → App). Com o botão do navegador, instala
 * ali mesmo; no iPhone e nos outros, mostra os passos. "Agora não" segura por 30 dias; o
 * "Instalar o app" do rodapé (RodapeApp.vue) reabre quando a pessoa quiser.
 * A regra de quando aparecer: utils/instalacao.js. Nada aqui consulta nada.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'
import { deveMostrarBanner } from '@/utils/instalacao'
import PassosInstalar from './PassosInstalar.vue'

const ESPERA_MS = 4000 // deixa a pessoa ver a tela antes de pedir alguma coisa

const instalacao = useInstalacaoStore()
const ui = useUiStore()
const dispensadoEm = useLocalStorage('mustwatch:instalar-dispensado', 0)

const pronto = ref(false)
const vendoPassos = ref(false)
const celular = ref(false)
let relogio = null

onMounted(() => {
  celular.value = Boolean(window.matchMedia?.('(pointer: coarse)').matches) || window.innerWidth <= 760
  relogio = setTimeout(() => { pronto.value = true }, ESPERA_MS)
})
onBeforeUnmount(() => clearTimeout(relogio))

const visivel = computed(() => Boolean(instalacao.modo) && (instalacao.bannerPedido
  || (pronto.value && deveMostrarBanner({ modo: instalacao.modo, celular: celular.value, dispensadoEm: dispensadoEm.value }))))

// pedido pelo rodapé: já abre com os passos (quem tocou ali quer saber como)
watch(() => instalacao.bannerPedido, (pedido) => { if (pedido) vendoPassos.value = instalacao.modo !== 'prompt' })

function dispensar() {
  dispensadoEm.value = Date.now()
  instalacao.bannerPedido = false
  vendoPassos.value = false
}

async function instalar() {
  const aceitou = await instalacao.instalar()
  if (aceitou) ui.avisar('Must Watch instalado ✓')
  instalacao.bannerPedido = false
}
</script>

<template>
  <Transition name="banner">
    <aside v-if="visivel" class="banner-instalar radius-default d-grid gap-sx p-default" aria-labelledby="banner-instalar-titulo">
      <div class="d-flex align-center gap-default">
        <img class="icone radius-sx" src="/icon-192.png" alt="" width="48" height="48" />
        <div class="textos d-grid">
          <strong id="banner-instalar-titulo">Instale o Must Watch</strong>
          <span>Abra direto da tela inicial, em tela cheia, e receba avisos no celular.</span>
        </div>
      </div>
      <PassosInstalar v-if="vendoPassos && instalacao.modo !== 'prompt'" :modo="instalacao.modo" />
      <div class="acoes d-flex justify-end align-center gap-sx">
        <button class="agora-nao" type="button" @click="dispensar">Agora não</button>
        <button v-if="instalacao.modo === 'prompt'" class="btn primary radius-md smaller" type="button" @click="instalar">Instalar</button>
        <button v-else class="btn primary radius-md smaller" type="button" :aria-expanded="vendoPassos" @click="vendoPassos = !vendoPassos">
          {{ vendoPassos ? 'Esconder' : 'Como instalar' }}
        </button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
/* celular: acima da barra de baixo; computador: no canto, sem cobrir o conteúdo do meio */
.banner-instalar {
  position: fixed;
  z-index: 54; /* abaixo da barra de navegação (55) */
  left: 16px;
  right: 16px;
  bottom: calc(env(safe-area-inset-bottom) + 88px);
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background: var(--ink); /* opaco: o texto da página não pode aparecer por trás */
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
}
@media (min-width: 761px) {
  .banner-instalar { left: auto; right: 24px; bottom: 24px; width: 400px; }
}
.icone { flex: 0 0 48px; }
.textos { flex: 1; min-width: 0; }
.textos strong { font-family: var(--display); font-size: 16px; }
.textos span { color: var(--muted); font-size: 12px; line-height: 1.5; }
/* "Agora não" discreto: o destaque é de instalar */
.agora-nao {
  min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; background: none; color: var(--muted);
  font-family: var(--ui); font-size: 13px; font-weight: 700; cursor: pointer;
}
.agora-nao:hover { color: var(--cream); background: rgba(244, 237, 224, 0.06); }
.banner-enter-active, .banner-leave-active { transition: opacity 0.25s ease, translate 0.25s ease; }
.banner-enter-from, .banner-leave-to { opacity: 0; translate: 0 16px; }
@media (prefers-reduced-motion: reduce) {
  .banner-enter-active, .banner-leave-active { transition: none; }
}
</style>
