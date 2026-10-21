<script setup>
/*
 * "Instale o Must Watch": aparece sozinho, alguns segundos depois de abrir o app, para quem ainda
 * não instalou (antes isso ficava escondido em Perfil → App). Com o botão do navegador, instala
 * ali mesmo; no iPhone e nos outros, mostra os passos daquele navegador (PassosInstalar.vue);
 * dentro do Instagram/WhatsApp, pede para abrir no navegador. "Agora não" segura por 30 dias;
 * o "Instalar o app" do rodapé (RodapeApp.vue) leva para /instalar, com o guia completo.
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

const visivel = computed(() => pronto.value
  && deveMostrarBanner({ modo: instalacao.modo, celular: celular.value, dispensadoEm: dispensadoEm.value }))

const texto = computed(() => {
  const app = instalacao.navegador.app
  if (instalacao.modo !== 'app') return 'Abra direto da tela inicial, em tela cheia, e receba avisos no celular.'
  const certo = instalacao.navegador.sistema === 'ios' ? 'Safari' : 'Chrome'
  return `Você está no navegador ${app.nome ? `do ${app.nome}` : 'de outro app'}, que não instala apps. Abra no ${certo} para instalar.`
})

// os outros cartões flutuantes esperam a vez (PerguntaSatisfacao)
watch(visivel, (v) => { instalacao.bannerVisivel = v }, { immediate: true })
onBeforeUnmount(() => { instalacao.bannerVisivel = false })

function dispensar() {
  dispensadoEm.value = Date.now()
  vendoPassos.value = false
}

async function instalar() {
  const aceitou = await instalacao.instalar()
  if (aceitou) ui.avisar('Must Watch instalado ✓')
}
</script>

<template>
  <AvisoFlutuante
    :aberto="visivel"
    titulo="Instale o Must Watch"
    :texto="texto"
  >
    <PassosInstalar v-if="vendoPassos && instalacao.modo !== 'prompt'" />
    <template #acoes>
      <button class="agora-nao" type="button" @click="dispensar">Agora não</button>
      <button v-if="instalacao.modo === 'prompt'" class="btn primary radius-md smaller" type="button" @click="instalar">Instalar</button>
      <button v-else class="btn primary radius-md smaller" type="button" :aria-expanded="vendoPassos" @click="vendoPassos = !vendoPassos">
        {{ vendoPassos ? 'Esconder' : instalacao.modo === 'app' ? 'Como abrir' : 'Como instalar' }}
      </button>
    </template>
  </AvisoFlutuante>
</template>
