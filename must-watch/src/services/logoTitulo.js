/*
 * A logo do título aparece no fundo escuro do topo? Mede a versão pequena (w92) num canvas.
 * O image.tmdb.org não manda CORS, então a leitura dos pixels vai pela ponte de imagens
 * (functions/imagemProxy.js, cache de 1 ano na borda: cada logo acorda a função uma vez só, para
 * todo mundo). O veredito fica guardado no aparelho (até 400 logos): a mesma logo não é medida
 * de novo. Falha de rede não vira veredito (tenta na próxima visita).
 * Regras: utils/logoTitulo.js.
 */
import { logoClaro } from '@/utils/logoTitulo'

const CHAVE = 'mustwatch:logos-claras'
const MAXIMO = 400
const LADO = 48 // a medida não precisa de mais que isso

function lerVereditos() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {} } catch { return {} }
}
function guardarVeredito(caminho, claro) {
  try {
    const todos = { ...lerVereditos(), [caminho]: claro ? 1 : 0 }
    const chaves = Object.keys(todos)
    for (const velha of chaves.slice(0, Math.max(0, chaves.length - MAXIMO))) delete todos[velha]
    localStorage.setItem(CHAVE, JSON.stringify(todos))
  } catch { /* sem armazenamento: mede de novo na próxima vez */ }
}

function carregar(url) {
  return new Promise((ok, falhou) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => ok(img)
    img.onerror = () => falhou(new Error('logo não carregou'))
    img.src = url
  })
}

/* true/false; null quando não deu para medir (rede, ponte fora do ar) */
export async function logoLegivel(caminho) {
  const salvo = lerVereditos()[caminho]
  if (salvo === 0 || salvo === 1) return salvo === 1
  try {
    const img = await carregar(`${window.location.origin}/img/t/p/w92${caminho}`)
    const largura = img.naturalWidth || img.width
    const altura = img.naturalHeight || img.height
    if (!largura || !altura) return null
    const escala = Math.min(1, LADO / Math.max(largura, altura))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(largura * escala))
    canvas.height = Math.max(1, Math.round(altura * escala))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const claro = logoClaro(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
    guardarVeredito(caminho, claro)
    return claro
  } catch {
    return null
  }
}

/* a primeira das candidatas (na ordem de utils/logoTitulo.js) que aparece no fundo escuro */
export async function primeiraLogoLegivel(caminhos = []) {
  for (const caminho of caminhos) {
    if (await logoLegivel(caminho)) return caminho
  }
  return null
}
