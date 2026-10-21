/*
  Instalação do app (PWA).
  - Chrome/Edge no Android e no computador avisam que o app pode ser instalado
    pelo evento "beforeinstallprompt". Guardamos esse evento para abrir a
    janela de instalação quando a pessoa tocar no botão.
  - Safari (iPhone/iPad) não tem esse evento: lá a instalação é manual,
    pelo botão Compartilhar → "Adicionar à Tela de Início".
  - Dentro do Instagram, WhatsApp etc. não dá para instalar: o passo é abrir no navegador.
  Qual navegador é (e o passo a passo de cada um): utils/navegador.js e utils/instalacao.js.
*/
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { lerNavegador } from '@/utils/navegador'

// O evento pode chegar antes do Vue montar a tela, então é capturado aqui,
// assim que este arquivo é importado (pelo main.js).
let eventoGuardado = null
const ouvintes = new Set()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // não mostra a barrinha automática; usamos o nosso botão
    eventoGuardado = e
    ouvintes.forEach((fn) => fn(e))
  })
  window.addEventListener('appinstalled', () => {
    eventoGuardado = null
    ouvintes.forEach((fn) => fn(null, true))
  })
}

// lido uma vez: o navegador não muda com a página aberta
const navegadorAtual = typeof navigator === 'undefined'
  ? lerNavegador('')
  : lerNavegador(navigator.userAgent, { plataforma: navigator.platform, toques: navigator.maxTouchPoints })

const jaInstalado = () =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone)

export const useInstalacaoStore = defineStore('instalacao', () => {
  const evento = ref(eventoGuardado)
  const instalado = ref(jaInstalado())

  ouvintes.add((e, acabouDeInstalar) => {
    evento.value = e
    if (acabouDeInstalar) instalado.value = true
  })

  // 'prompt' = botão que abre a instalação | 'app' = dentro de outro app (abrir no navegador)
  // 'ios' = instruções do iPhone | 'menu' = navegador sem o evento (instruções pelo menu)
  // null = já instalado
  const modo = computed(() => {
    if (instalado.value) return null
    if (evento.value) return 'prompt'
    if (navegadorAtual.app) return 'app'
    if (navegadorAtual.sistema === 'ios') return 'ios'
    return 'menu'
  })

  async function instalar() {
    if (!evento.value) return false
    const e = evento.value
    evento.value = null // o mesmo evento só pode ser usado uma vez
    eventoGuardado = null
    await e.prompt()
    const { outcome } = await e.userChoice
    return outcome === 'accepted'
  }

  // o banner está na tela agora (outros cartões flutuantes esperam a vez: PerguntaSatisfacao)
  const bannerVisivel = ref(false)

  return { modo, navegador: navegadorAtual, instalado, instalar, bannerVisivel }
})
