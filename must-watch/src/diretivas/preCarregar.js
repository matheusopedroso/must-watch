/*
 * v-pre-carregar="midia": começa a buscar os detalhes do título antes da página abrir —
 * no toque (celular) ou depois de ~120 ms com o mouse em cima (desktop). Quando a
 * página abre, a consulta ao TMDB já está no cache e o conteúdo aparece na hora.
 * Busca sem as notas externas (OMDb), que a página pede ao abrir; cada título é
 * pré-carregado no máximo uma vez por sessão. O serviço dos detalhes só baixa no primeiro
 * pré-carregamento (fora da primeira abertura do app: ele é só de quem toca num título).
 *
 * Com o mouse parado em cima por ~0,3 s, também já baixa a cena do topo da página (aquecerTopo):
 * a imagem grande, a mais demorada da página, já está a caminho quando ela abre. Espera mais que
 * os detalhes (um JSON pequeno) porque a cena pesa centenas de KB: quem só passeia o mouse pela
 * lista não baixa a cena de cada cartão. No toque, não: do dedo encostar ao toque terminar são ~0,1 s
 * (a página já pede a cena na hora), e encostar também é começar a rolar a lista — baixaria a
 * cena grande de cada cartão que o dedo passa.
 *
 * v-aquecer-topo="cena": só a parte da cena, para cartões que abrem outra página com o mesmo
 * topo (a franquia e a coleção: CartaoColecao.vue).
 */
import { imagemFundo, SIZES_CENA, srcsetBanner } from '@/services/tmdb/imagens'
import { deveAdiantar } from '@/router/preCarregarTelas'

const jaPedidos = new Set()

export function preCarregar(midia) {
  if (!midia?.tipo || !midia?.id) return
  const chave = `${midia.tipo}:${midia.id}`
  if (jaPedidos.has(chave)) return
  jaPedidos.add(chave)
  import('@/services/tmdb/detalhes')
    .then(({ detalhes }) => detalhes(midia.tipo, midia.id, { comNotas: false }))
    .catch(() => jaPedidos.delete(chave))
}

/*
 * Baixa a cena do topo do jeito que a página vai pedir (a .hero-cena das telas largas: srcset e
 * sizes iguais), para a página achar no cache. Só em tela larga (no celular o topo é a galeria,
 * e o celular não chega aqui: é só o mouse) e fora da "economia de dados".
 */
const aquecidas = new Set()
export function aquecerTopo(cena) {
  if (!cena || aquecidas.has(cena) || typeof window === 'undefined') return
  if (!window.matchMedia?.('(min-width: 561px)').matches || !deveAdiantar(navigator.connection)) return
  aquecidas.add(cena)
  const img = new window.Image()
  img.decoding = 'async'
  img.sizes = SIZES_CENA // antes do srcset: a escolha da versão usa os dois
  img.srcset = srcsetBanner(cena) || ''
  img.src = imagemFundo(cena)
}

/* com o mouse parado em cima, cada [espera em ms, ação] (passar de raspão não conta); o toque, na hora */
function ouvir(el, { mouse, toque }) {
  let timers = []
  const sair = () => { timers.forEach(clearTimeout); timers = [] }
  const ao = {
    entrar: (e) => {
      if (e.pointerType !== 'mouse') return
      sair()
      timers = mouse.map(([espera, acao]) => setTimeout(acao, espera))
    },
    sair,
    tocar: () => toque?.(),
  }
  el._preCarregar = ao
  el.addEventListener('pointerenter', ao.entrar)
  el.addEventListener('pointerleave', ao.sair)
  if (toque) el.addEventListener('touchstart', ao.tocar, { passive: true })
}

function parar(el) {
  const ao = el._preCarregar
  if (!ao) return
  el.removeEventListener('pointerenter', ao.entrar)
  el.removeEventListener('pointerleave', ao.sair)
  el.removeEventListener('touchstart', ao.tocar)
}

export default {
  mounted(el, binding) {
    el._midia = binding.value
    ouvir(el, {
      mouse: [[120, () => preCarregar(el._midia)], [300, () => aquecerTopo(el._midia?.fundo)]],
      toque: () => preCarregar(el._midia),
    })
  },
  updated(el, binding) {
    el._midia = binding.value
  },
  unmounted: parar,
}

export const aquecerTopoDiretiva = {
  mounted(el, binding) {
    el._cena = binding.value
    ouvir(el, { mouse: [[300, () => aquecerTopo(el._cena)]] })
  },
  updated(el, binding) {
    el._cena = binding.value
  },
  unmounted: parar,
}
