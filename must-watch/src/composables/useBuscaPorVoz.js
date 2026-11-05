/*
 * Busca por voz com o reconhecimento do próprio navegador (Web Speech API): sem biblioteca, sem
 * servidor, sem custo. Existe no Chrome (Android e computador), no Edge e no Safari (iPhone e Mac);
 * onde não existe (Firefox), `disponivel` fica false e a tela nem mostra o microfone.
 *
 *   const voz = useBuscaPorVoz({ aoOuvir: (texto, final) => … })
 *   voz.disponivel · voz.ouvindo · voz.alternar() · voz.parar()
 * aoOuvir recebe o texto enquanto a pessoa fala (final = false) e o texto final (final = true).
 * O idioma é o do app (utils/regiao.js). Erros viram aviso (utils/fala.js).
 */
import { onBeforeUnmount, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { idiomaAtual } from '@/utils/regiao'
import { limparFala, mensagemDoErroDeVoz } from '@/utils/fala'

const Reconhecimento = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

export function useBuscaPorVoz({ aoOuvir }) {
  const ui = useUiStore()
  const disponivel = Boolean(Reconhecimento)
  const ouvindo = ref(false)
  let rec = null

  function ouvir() {
    if (!disponivel || ouvindo.value) return
    rec = new Reconhecimento()
    rec.lang = idiomaAtual() || 'pt-BR'
    rec.interimResults = true // o texto aparece no campo enquanto a pessoa fala
    rec.maxAlternatives = 1
    rec.continuous = false // para sozinho na pausa
    rec.onresult = (e) => {
      const texto = limparFala(Array.from(e.results, (r) => r[0]?.transcript || '').join(' '))
      const final = e.results[e.results.length - 1]?.isFinal === true
      if (texto) aoOuvir(texto, final)
    }
    rec.onerror = (e) => {
      const mensagem = mensagemDoErroDeVoz(e.error)
      if (mensagem) ui.avisar(mensagem)
    }
    rec.onend = () => { ouvindo.value = false; rec = null }
    try {
      rec.start()
      ouvindo.value = true
    } catch {
      rec = null // já estava ouvindo (dois toques rápidos)
    }
  }

  function parar() {
    rec?.stop()
  }

  const alternar = () => (ouvindo.value ? parar() : ouvir())

  onBeforeUnmount(() => rec?.abort())

  return { disponivel, ouvindo, alternar, parar }
}
