/*
 * A prévia numa moldura de celular: o editor (Admin) mostra a página num <iframe> estreito, que
 * carrega uma rota só de prévia (views/PreviaView.vue: /previa/especial e /previa/colecao). Dentro do iframe, a tela tem a
 * largura de um celular de verdade, então valem as regras de celular do CSS (@media) e de
 * useFormatoDaTela — o que não dá para ver só encolhendo uma caixa na tela do computador.
 *
 * O que está no editor ainda não foi salvo: vai por mensagem (postMessage, só para o mesmo
 * endereço do app). A prévia avisa que está pronta e o editor manda; a cada mudança, manda de novo.
 *
 *   editor:  const quadro = ref(null); useEnviarPrevia('especial', quadro, () => previa.value)
 *            <iframe ref="quadro" src="/previa/especial" />
 *   prévia:  const especial = useReceberPrevia('especial')
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import '@/assets/components/_previa-celular.scss' // só nas telas que usam (fora do CSS da primeira abertura)

const canalDe = (nome) => `mustwatch:previa-${nome}`
const daqui = (e) => e.origin === window.location.origin

/* no editor: manda os dados ao iframe quando ele fica pronto e a cada mudança (uma por vez, a cada 300 ms) */
export function useEnviarPrevia(nome, quadro, dados) {
  const canal = canalDe(nome)
  let espera = 0
  function enviar() {
    const destino = quadro.value?.contentWindow
    if (!destino) return
    destino.postMessage({ canal, dados: JSON.parse(JSON.stringify(dados() ?? null)) }, window.location.origin)
  }
  function ouvir(e) {
    if (daqui(e) && e.source === quadro.value?.contentWindow && e.data?.canal === canal && e.data.pronta) enviar()
  }
  onMounted(() => window.addEventListener('message', ouvir))
  onBeforeUnmount(() => {
    window.removeEventListener('message', ouvir)
    clearTimeout(espera)
  })
  watch(dados, () => {
    clearTimeout(espera)
    espera = setTimeout(enviar, 300)
  }, { deep: true })
}

/* na prévia: avisa o editor que está pronta e guarda o que ele mandar (null até chegar) */
export function useReceberPrevia(nome) {
  const canal = canalDe(nome)
  const dados = ref(null)
  function ouvir(e) {
    if (daqui(e) && e.source === window.parent && e.data?.canal === canal) dados.value = e.data.dados
  }
  onMounted(() => {
    window.addEventListener('message', ouvir)
    if (window.parent !== window) window.parent.postMessage({ canal, pronta: true }, window.location.origin)
  })
  onBeforeUnmount(() => window.removeEventListener('message', ouvir))
  return dados
}
