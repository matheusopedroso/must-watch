/*
 * O "ouvir" rápido das amostras de voz nos cartões (components/BotaoOuvirVoz.vue): um <audio> só
 * para o app inteiro — tocar outra voz para a anterior, e sair da página para o som.
 *
 *   const voz = useOuvirVoz()
 *   voz.alternar(chave, link)   // toca ou pausa
 *   voz.tocando.value           // a chave que está tocando (null: nenhuma)
 *   voz.andamento.value         // 0 a 1, do que está tocando
 * Nenhuma leitura: o link vem do complemento da pessoa, que o cartão já carregou.
 */
import { onBeforeUnmount, ref } from 'vue'

const tocando = ref(null)
const andamento = ref(0)
let audio = null

function parar() {
  audio?.pause()
  tocando.value = null
  andamento.value = 0
}

function obterAudio() {
  if (audio || typeof Audio === 'undefined') return audio
  audio = new Audio()
  audio.preload = 'none'
  audio.addEventListener('timeupdate', () => { andamento.value = audio.duration ? audio.currentTime / audio.duration : 0 })
  audio.addEventListener('ended', parar)
  audio.addEventListener('error', parar)
  return audio
}

export function useOuvirVoz() {
  const minhas = new Set() // as chaves que este componente tocou: ao sair, para só o som dele

  async function alternar(chave, link) {
    const el = obterAudio()
    if (!el || !chave || !link) return false
    if (tocando.value === chave) { parar(); return true }
    parar()
    el.src = link
    tocando.value = chave
    minhas.add(chave)
    try {
      await el.play()
      return true
    } catch {
      if (tocando.value === chave) parar()
      return false
    }
  }

  onBeforeUnmount(() => { if (minhas.has(tocando.value)) parar() })

  return { tocando, andamento, alternar, parar }
}
