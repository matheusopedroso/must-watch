/*
 * Mudar a ordem de uma lista arrastando pela alça (funciona no mouse e no toque). Os itens são os
 * filhos diretos do elemento `lista`; cada um tem um botão com a classe "alca-arrastar"
 * (assets/components/_reordenar.scss):
 *
 *   const lista = ref(null)
 *   const ordem = useReordenar(lista, (de, para) => salvar(moverPara(itens, de, para)))
 *   <ol ref="lista">
 *     <li v-for="(x, i) in itens" :key="x.id">
 *       <button class="botao-icone alca-arrastar" @pointerdown="ordem.arrastar($event, i)" @keydown="ordem.teclado($event, i)">
 *
 * Enquanto arrasta, só mexe no transform (os outros abrem o lugar, animando); a lista muda uma
 * vez só, ao soltar. Perto da borda, rola quem tem a lista: a página, ou o modal (ou a caixa) que
 * rola por dentro, se a lista estiver num. Esc cancela. Pelo teclado, as setas
 * ↑ ↓ na alça sobem e descem um lugar (e a alça continua com o foco).
 * As contas estão em utils/reordenar.js.
 */
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { deslocamentos, destinoDoArrasto, rolagemNaBorda } from '@/utils/reordenar'
import '@/assets/components/_reordenar.scss' // só nas telas que usam (fora do CSS da primeira abertura)

/* quem rola a lista: o primeiro de fora que rola por dentro (um modal), senão a página */
function roladorDe(el) {
  for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p)
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return window
}
const rolagemDe = (r) => (r === window ? window.scrollY : r.scrollTop)
/* a faixa visível de quem rola: onde começa (na tela) e a altura */
const janelaDe = (r) => (r === window ? { topo: 0, altura: window.innerHeight } : (({ top, height }) => ({ topo: top, altura: height }))(r.getBoundingClientRect()))

export function useReordenar(lista, mover) {
  const arrastando = ref(-1) // o índice do item que está sendo arrastado (-1 = nenhum)
  let estado = null

  function desenhar() {
    const { de, itens, caixas, y0, y, rolador } = estado
    // não sai da lista: no máximo até o lugar do primeiro (para cima) e do último (para baixo)
    const ultimo = caixas[caixas.length - 1]
    const dy = Math.min(Math.max(y + rolagemDe(rolador) - y0, caixas[0].topo - caixas[de].topo),
      ultimo.topo + ultimo.altura - caixas[de].topo - caixas[de].altura)
    estado.para = destinoDoArrasto(caixas, de, dy)
    const anda = deslocamentos(caixas, de, estado.para)
    itens.forEach((item, j) => {
      const d = j === de ? dy : anda[j]
      item.style.transform = d ? `translateY(${d}px)` : ''
    })
  }

  function mexer(e) {
    if (!estado) return
    estado.y = e.clientY
    desenhar()
  }

  function rolar() {
    if (!estado) return
    const { topo, altura } = janelaDe(estado.rolador)
    const passo = rolagemNaBorda(estado.y - topo, altura, { zona: Math.min(96, altura / 4) })
    if (passo) {
      estado.rolador.scrollBy(0, passo)
      desenhar()
    }
    estado.quadro = requestAnimationFrame(rolar)
  }

  const escape = (e) => { if (e.key === 'Escape') terminar(false) }
  const soltar = () => terminar(true)
  const cancelar = () => terminar(false)

  function ouvir(ligar) {
    const metodo = ligar ? 'addEventListener' : 'removeEventListener'
    window[metodo]('pointermove', mexer)
    window[metodo]('pointerup', soltar)
    window[metodo]('pointercancel', cancelar)
    window[metodo]('keydown', escape)
  }

  function limpar(el, itens) {
    el?.classList.remove('reordenando')
    itens.forEach((item) => {
      item.classList.remove('arrastado')
      item.style.transform = ''
    })
  }

  function arrastar(e, i) {
    if (e.button !== 0 || estado) return
    const el = lista.value
    const itens = el ? [...el.children] : []
    if (itens.length < 2 || !itens[i]) return
    e.preventDefault()
    const rolador = roladorDe(el)
    const rolagem = rolagemDe(rolador)
    const caixas = itens.map((item) => {
      const r = item.getBoundingClientRect()
      return { topo: r.top + rolagem, altura: r.height }
    })
    estado = { de: i, para: i, el, itens, caixas, rolador, y0: e.clientY + rolagem, y: e.clientY, quadro: 0 }
    el.classList.add('reordenando')
    itens[i].classList.add('arrastado')
    arrastando.value = i
    ouvir(true)
    estado.quadro = requestAnimationFrame(rolar)
  }

  async function terminar(aplicar) {
    if (!estado) return
    const { de, para, el, itens, quadro } = estado
    estado = null
    cancelAnimationFrame(quadro)
    ouvir(false)
    arrastando.value = -1
    if (aplicar && para !== de) {
      mover(de, para)
      await nextTick() // a lista já está na ordem nova: tira os deslocamentos sem animar
      limpar(el, itens)
      return
    }
    /* não mudou: volta para o lugar animando, e só depois desliga o modo de arrasto */
    itens[de].classList.remove('arrastado')
    itens.forEach((item) => { item.style.transform = '' })
    setTimeout(() => { if (!estado) el.classList.remove('reordenando') }, 200)
  }

  async function teclado(e, i) {
    const passo = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!passo || estado) return
    e.preventDefault()
    const para = i + passo
    if (para < 0 || para >= (lista.value?.children.length || 0)) return
    mover(i, para)
    await nextTick()
    lista.value?.children[para]?.querySelector('.alca-arrastar')?.focus()
  }

  onBeforeUnmount(() => {
    if (!estado) return
    cancelAnimationFrame(estado.quadro)
    ouvir(false)
    estado = null
  })

  return { arrastar, teclado, arrastando }
}
