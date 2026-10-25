/*
 * A capa que "voa" (View Transitions do navegador): tocar num cartão leva o pôster até o topo da
 * página do título, como num app instalado; voltar faz o caminho de volta quando o cartão está à
 * vista. Ligado no main.js (ligarTransicaoDeCapa(router)); o desenho fica em base/_transicoes.scss.
 *
 * Como funciona: o navegador fotografa a tela, o roteador troca a página e ele anima da foto
 * antiga para a nova. O elemento com view-transition-name "capa" nas duas fotos é o que voa:
 *   ida   — o pôster do cartão tocado (data-capa="filme:603", components/CartaoMidia.vue) →
 *           o pôster da página (no celular, a 1ª cena do topo ou o fundo)
 *   volta — o topo da página → o cartão do mesmo título, se ele estiver na tela
 * A espera pela página nova é curta (MAX_ESPERA_MS): se ela ainda não tem o topo (dados chegando),
 * a troca vira só um esmaecer. Sem suporte (Firefox, iOS < 18) ou com "reduzir movimento": nada muda.
 */
export const NOME_CAPA = 'capa'
const MAX_ESPERA_MS = 300
// o topo da página do título, do mais parecido com um pôster ao fundo (o 1º visível vale)
// a cena grande do banner do título (computador) vem antes do fundo desfocado (celular sem galeria)
const ALVOS_NO_TITULO = ['.hero-pagina .poster', '.hero-pagina .hero-cena', '.hero-pagina .galeria .cena', '.hero-pagina .hero-backdrop']

export const suportaTransicao = () => typeof document !== 'undefined'
  && typeof document.startViewTransition === 'function'
  && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* visível e (pelo menos em parte) dentro da tela */
export function naTela(el) {
  if (!el?.getBoundingClientRect) return false
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < (globalThis.innerHeight || 0)
}

export const alvoNoTitulo = (raiz = document) => ALVOS_NO_TITULO.map((s) => raiz.querySelector(s)).find(naTela) || null
export const cartaoNaTela = (chave, raiz = document) => [...raiz.querySelectorAll(`[data-capa="${chave}"]`)].find(naTela) || null

/* a ida e a volta entre uma tela e o título → { chave, ida } ou null (outras trocas não animam) */
export function trocaComCapa(para, de) {
  const titulo = (r) => r?.name === 'detalhes' && r.params?.tipo && r.params?.id
  if (titulo(para) && de?.name && !titulo(de)) return { chave: `${para.params.tipo}:${para.params.id}`, ida: true }
  if (titulo(de) && para?.name && !titulo(para)) return { chave: `${de.params.tipo}:${de.params.id}`, ida: false }
  return null
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
async function esperarElemento(achar, limite = MAX_ESPERA_MS) {
  const fim = Date.now() + limite
  for (;;) {
    const el = achar()
    if (el || Date.now() >= fim) return el
    await esperar(16)
  }
}

export function ligarTransicaoDeCapa(router) {
  if (!suportaTransicao()) return
  let tocado = null
  // o cartão tocado (o mesmo título pode estar em duas faixas: vale o do toque)
  document.addEventListener('click', (e) => { tocado = e.target?.closest?.('[data-capa]') || null }, true)

  router.beforeResolve((para, de) => {
    const troca = trocaComCapa(para, de)
    const daVez = tocado
    tocado = null
    if (!troca) return true
    const origem = troca.ida ? (daVez?.dataset.capa === troca.chave && naTela(daVez) ? daVez : null) : alvoNoTitulo()
    if (!origem) return true

    return new Promise((seguir) => {
      let destino = null
      origem.style.viewTransitionName = NOME_CAPA
      const limpar = () => {
        origem.style.viewTransitionName = ''
        if (destino) destino.style.viewTransitionName = ''
      }
      try {
        const transicao = document.startViewTransition(async () => {
          origem.style.viewTransitionName = ''
          seguir(true) // o roteador troca a página agora (a foto antiga já foi tirada)
          destino = await esperarElemento(() => (troca.ida ? alvoNoTitulo() : cartaoNaTela(troca.chave)))
          if (destino) destino.style.viewTransitionName = NOME_CAPA
        })
        transicao.finished.finally(limpar)
      } catch {
        limpar()
        seguir(true)
      }
    })
  })
}
