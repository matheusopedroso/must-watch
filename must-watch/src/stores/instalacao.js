/*
  Instalação do app (PWA).
  - Chrome/Edge no Android e no computador avisam que o app pode ser instalado
    pelo evento "beforeinstallprompt". Guardamos esse evento para abrir a
    janela de instalação quando a pessoa tocar no botão.
  - Safari (iPhone/iPad) não tem esse evento: lá a instalação é manual,
    pelo botão Compartilhar → "Adicionar à Tela de Início".
*/
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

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

const ehIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) // iPad "desktop"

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

  // 'prompt' = botão que abre a instalação | 'ios' = instruções do Safari
  // 'menu' = navegador sem o evento (instruções pelo menu) | null = não mostrar
  const modo = computed(() => {
    if (instalado.value) return null
    if (evento.value) return 'prompt'
    if (ehIOS()) return 'ios'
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

  /* "Instalar o app" do rodapé: reabre o banner mesmo depois do "Agora não" */
  const bannerPedido = ref(false)
  // o banner está na tela agora (outros cartões flutuantes esperam a vez: PerguntaSatisfacao)
  const bannerVisivel = ref(false)
  const pedirBanner = () => { bannerPedido.value = true }

  return { modo, instalado, instalar, bannerPedido, pedirBanner, bannerVisivel }
})
