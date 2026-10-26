/*
 * A troca de página nas telas de título (título, temporada e episódio), com as View Transitions
 * do navegador: a tela antiga some rápido e a nova entra esmaecendo, com um leve zoom
 * ("fade through"). Ligado no main.js (ligarTransicaoDePagina(router)); o desenho fica em
 * base/_transicoes.scss.
 *
 * Antes era a "capa que voa": o pôster do cartão crescia até o topo do título. No computador o
 * destino era o banner da largura toda (16:9) e, sem os dados prontos, a página nova chegava vazia
 * e o conteúdo pulava depois — parecia um defeito. Agora a foto nova só é tirada quando o topo do
 * título já está na tela (ou depois de MAX_ESPERA_MS, o que vier antes).
 *
 * Só anima quando a PÁGINA muda (outro endereço), não quando muda só o ?parâmetro (as abas).
 * Sem suporte (Firefox, iOS < 18) ou com "reduzir movimento": a troca é direta, como antes.
 * Testes em tests/transicao-pagina.test.mjs.
 */
import { nextTick } from 'vue'

const MAX_ESPERA_MS = 400
export const PAGINAS_DE_TITULO = new Set(['detalhes', 'temporada', 'episodio'])
// o topo das páginas de título, pronto para a foto (o nome ou o logo dentro do banner)
const TOPO_PRONTO = '.hero-pagina .hero-info'

export const suportaTransicao = () => typeof document !== 'undefined'
  && typeof document.startViewTransition === 'function'
  && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* anima? Indo para uma tela de título ou saindo dela, e só quando o endereço muda */
export function trocaAnimada(para, de) {
  if (!para?.name || !de?.name || para.path === de.path) return false
  return PAGINAS_DE_TITULO.has(para.name) || PAGINAS_DE_TITULO.has(de.name)
}

// setTimeout, não requestAnimationFrame: durante a troca o navegador congela o desenho da tela e o
// rAF não roda — a espera travava até o limite do navegador (4 s) e a página parecia parada
const quadro = () => new Promise((r) => setTimeout(r, 16))
async function esperarAte(pronto, limite) {
  const fim = performance.now() + limite
  while (!pronto() && performance.now() < fim) await quadro()
}

export function ligarTransicaoDePagina(router) {
  if (!suportaTransicao()) return
  let terminou = null // resolve no afterEach da navegação animada

  router.afterEach(() => { terminou?.(); terminou = null })

  router.beforeResolve((para, de) => {
    if (!trocaAnimada(para, de)) return true
    return new Promise((seguir) => {
      try {
        const transicao = document.startViewTransition(async () => {
          const inicio = performance.now()
          const navegou = new Promise((r) => { terminou = r })
          seguir(true) // o roteador troca a página agora (a foto antiga já foi tirada)
          await Promise.race([navegou, new Promise((r) => setTimeout(r, MAX_ESPERA_MS))])
          await nextTick()
          const resto = Math.max(0, MAX_ESPERA_MS - (performance.now() - inicio))
          // título: espera o topo aparecer (os dados chegando); outras telas: a rolagem assentar
          if (PAGINAS_DE_TITULO.has(para.name)) await esperarAte(() => document.querySelector(TOPO_PRONTO), resto)
          await quadro()
        })
        // pulada (outra navegação no meio, aba escondida): sem erro no console, a página já trocou
        transicao.ready.catch(() => {})
        transicao.finished.catch(() => {})
      } catch {
        seguir(true)
      }
    })
  })
}
