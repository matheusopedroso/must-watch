/*
 * Rolagem entre telas (scrollBehavior do roteador).
 *
 * Voltar para uma tela devolve a posição em que ela estava — mas a tela que volta ainda está
 * montando (dados do cache chegam um instante depois, imagens ganham altura): devolver a posição
 * na hora deixava a página parar antes (rolou até 600, voltava em 366). Agora espera, quadro a
 * quadro, a página ter altura para aquela posição — no máximo ESPERA_MAXIMA; passou disso, vai
 * até onde der.
 * Tela nova abre no topo; mudar só a query da mesma tela (aba, filtro) não mexe na rolagem.
 * Link com âncora (/sobre#dados): espera a seção existir (a tela é carregada sob demanda) e para nela,
 * abaixo do menu flutuante (--topo-pagina, 92px → 96, múltiplo de 8); não achou a tempo, o topo.
 */
export const ESPERA_MAXIMA = 1200
const FOLGA_DO_MENU = 96

/* a página já tem altura para rolar até `topo`? (4px de folga para arredondamento) */
export const cabeNaPagina = (topo, alturaDaPagina, alturaDaJanela) => alturaDaPagina - alturaDaJanela >= topo - 4

export function rolagemEntreTelas(to, from, posicaoSalva) {
  if (to.path === from.path) return false
  if (!posicaoSalva && to.hash && typeof window !== 'undefined') return esperarAncora(to.hash)
  if (!posicaoSalva) return { top: 0 }
  if (typeof window === 'undefined') return posicaoSalva
  return new Promise((pronto) => {
    const inicio = performance.now()
    const tentar = () => {
      const cabe = cabeNaPagina(posicaoSalva.top || 0, document.documentElement.scrollHeight, window.innerHeight)
      if (cabe || performance.now() - inicio > ESPERA_MAXIMA) pronto(posicaoSalva)
      else requestAnimationFrame(tentar)
    }
    requestAnimationFrame(tentar)
  })
}

function esperarAncora(hash) {
  return new Promise((pronto) => {
    const inicio = performance.now()
    const tentar = () => {
      let existe = null
      try { existe = document.querySelector(hash) } catch { /* âncora que não é seletor válido */ }
      if (existe) pronto({ el: hash, top: FOLGA_DO_MENU })
      else if (performance.now() - inicio > ESPERA_MAXIMA) pronto({ top: 0 })
      else requestAnimationFrame(tentar)
    }
    requestAnimationFrame(tentar)
  })
}

/* tocar na aba da barra que já está aberta: volta ao topo (suave, menos para quem pediu menos movimento) */
export function voltarAoTopo() {
  const menos = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: menos ? 'auto' : 'smooth' })
}
