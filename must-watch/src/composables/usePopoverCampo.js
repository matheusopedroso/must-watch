/*
 * A janelinha que abre de um campo (o calendário do CampoData, a lista do CampoSelect): no
 * computador, embaixo do campo (ou em cima, se não couber); no celular (≤560 px), uma folha na
 * parte de baixo da tela. Vai para o <body> (Teleport): dentro de um modal com rolagem ela não é
 * cortada. Fecha com clique fora; a tela rolando ou mudando de tamanho reposiciona.
 *
 *   const campo = ref(null), pop = ref(null)
 *   const popover = usePopoverCampo(campo, pop, { mesmaLargura: true })
 *   popover.abrir() / popover.fechar() / popover.aberto / popover.celular / popover.posicao (o :style)
 *
 * O visual da janelinha: assets/components/_campo-pop.scss (.campo-pop, .campo-pop-fundo).
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

export function usePopoverCampo(campo, pop, { mesmaLargura = false } = {}) {
  const aberto = ref(false)
  const celular = ref(false)
  const posicao = ref({})

  function posicionar() {
    if (!aberto.value || !campo.value) return
    if (celular.value) { posicao.value = {}; return }
    const r = campo.value.getBoundingClientRect()
    const largura = mesmaLargura ? Math.max(r.width, 200) : (pop.value?.offsetWidth || 320)
    const altura = pop.value?.offsetHeight || 320
    const cabeEmbaixo = r.bottom + 8 + altura <= window.innerHeight - 8 || r.top < altura + 16
    const topo = cabeEmbaixo ? r.bottom + 8 : r.top - 8 - altura
    const esquerda = Math.min(Math.max(8, r.left), window.innerWidth - largura - 8)
    posicao.value = { top: `${Math.max(8, topo)}px`, left: `${esquerda}px`, ...(mesmaLargura ? { width: `${largura}px` } : {}) }
  }

  async function abrir() {
    celular.value = window.matchMedia('(max-width: 560px)').matches
    aberto.value = true
    await nextTick()
    posicionar()
  }

  function fechar(devolverFoco = true) {
    if (!aberto.value) return
    aberto.value = false
    if (devolverFoco) campo.value?.focus({ preventScroll: true })
  }

  function cliqueFora(e) {
    if (!aberto.value || pop.value?.contains(e.target) || campo.value?.contains(e.target)) return
    fechar(false)
  }
  const ligar = (sim) => {
    const metodo = sim ? 'addEventListener' : 'removeEventListener'
    document[metodo]('pointerdown', cliqueFora, true)
    window[metodo]('resize', posicionar)
    window[metodo]('scroll', posicionar, true)
  }
  watch(aberto, ligar)
  onBeforeUnmount(() => ligar(false))

  /* Tab gira dentro da janelinha (e o modal por trás não leva o foco embora) */
  function prenderTab(e, seletor = 'button:not([disabled]), select, [tabindex="0"]') {
    e.stopPropagation()
    const itens = [...(pop.value?.querySelectorAll(seletor) || [])].filter((x) => x.tabIndex !== -1)
    if (!itens.length) return
    const i = itens.indexOf(document.activeElement)
    const proximo = e.shiftKey ? (i <= 0 ? itens.length - 1 : i - 1) : (i === itens.length - 1 ? 0 : i + 1)
    e.preventDefault()
    itens[proximo].focus()
  }

  return { aberto, celular, posicao, abrir, fechar, posicionar, prenderTab }
}
