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
import AvisoFlutuante from './AvisoFlutuante.vue'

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

// os outros cartões flutuantes esperam a vez (PerguntaSatisfacao)
watch(visivel, (v) => { instalacao.bannerVisivel = v }, { immediate: true })
onBeforeUnmount(() => { instalacao.bannerVisivel = false })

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
  <AvisoFlutuante
    :aberto="visivel"
    titulo="Instale o Must Watch"
    texto="Abra direto da tela inicial, em tela cheia, e receba avisos no celular."
  >
    <PassosInstalar v-if="vendoPassos && instalacao.modo !== 'prompt'" :modo="instalacao.modo" />
    <template #acoes>
      <button class="agora-nao" type="button" @click="dispensar">Agora não</button>
      <button v-if="instalacao.modo === 'prompt'" class="btn primary radius-md smaller" type="button" @click="instalar">Instalar</button>
      <button v-else class="btn primary radius-md smaller" type="button" :aria-expanded="vendoPassos" @click="vendoPassos = !vendoPassos">
        {{ vendoPassos ? 'Esconder' : 'Como instalar' }}
      </button>
    </template>
  </AvisoFlutuante>
</template>
