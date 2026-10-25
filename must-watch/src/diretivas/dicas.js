/*
 * As dicas (tooltips) do app, no lugar do `title` nativo do navegador (aquele quadradinho cinza
 * que demora e não segue o visual do app). Sem biblioteca e sem mexer nos componentes: um único
 * ouvinte no documento pega QUALQUER elemento com `title` (ou `data-dica`) quando o mouse para em
 * cima ou o teclado foca, e mostra a dica do app no lugar.
 *
 *   instalarDicas()   // uma vez, no main.js
 *
 * Como funciona:
 *   - ao passar, o `title` vira `data-dica` (sem isso o navegador mostraria o dele também). Se o
 *     Vue trocar o title depois, ele volta a ser pego na próxima passada;
 *   - elemento sem nome para leitor de tela (sem texto, sem aria-label) ganha o aria-label com o
 *     texto da dica, para não perder o que o title dizia;
 *   - aparece depois de um instante (DEMORA), some ao sair, clicar, rolar ou apertar Esc;
 *   - só com mouse/caneta (no toque não existe "passar por cima") e com o foco do teclado.
 * A posição é utils/posicaoDica.js; o visual, assets/components/_dica.scss.
 */
import { posicaoDaDica } from '@/utils/posicaoDica'

const DEMORA = 350
let elemento = null // a dica (um só para o app inteiro)
let alvoAtual = null
let espera = null

function criar() {
  if (elemento) return elemento
  elemento = document.createElement('div')
  elemento.className = 'dica-app'
  elemento.setAttribute('role', 'tooltip')
  elemento.id = 'dica-app'
  document.body.appendChild(elemento)
  return elemento
}

/* o texto da dica do elemento (tirando o title nativo do caminho) */
function textoDe(alvo) {
  const title = alvo.getAttribute('title')
  if (title) {
    alvo.setAttribute('data-dica', title)
    alvo.removeAttribute('title')
    const semNome = !alvo.getAttribute('aria-label') && !alvo.getAttribute('aria-labelledby') && !alvo.textContent.trim()
    if (semNome) alvo.setAttribute('aria-label', title)
  }
  return alvo.getAttribute('data-dica') || ''
}

function mostrar(alvo) {
  const texto = textoDe(alvo)
  if (!texto) return
  const dica = criar()
  dica.textContent = texto
  dica.classList.remove('visivel')
  dica.style.left = '0px'
  dica.style.top = '0px'
  const r = alvo.getBoundingClientRect()
  const d = dica.getBoundingClientRect()
  const { x, y, lado, seta } = posicaoDaDica(r, { width: d.width, height: d.height }, { width: window.innerWidth, height: window.innerHeight })
  dica.style.left = `${x}px`
  dica.style.top = `${y}px`
  dica.style.setProperty('--seta', `${seta}px`)
  dica.dataset.lado = lado
  dica.classList.add('visivel')
  alvo.setAttribute('aria-describedby', 'dica-app')
}

function esconder() {
  clearTimeout(espera)
  espera = null
  if (alvoAtual?.getAttribute('aria-describedby') === 'dica-app') alvoAtual.removeAttribute('aria-describedby')
  alvoAtual = null
  elemento?.classList.remove('visivel')
}

const comDica = (no) => (no instanceof Element ? no.closest('[title], [data-dica]') : null)

function aoEntrar(alvo) {
  if (!alvo || alvo === alvoAtual) return
  esconder()
  alvoAtual = alvo
  // tira o title já: senão o navegador mostra o dele enquanto a nossa espera
  textoDe(alvo)
  espera = setTimeout(() => { if (alvoAtual === alvo && alvo.isConnected) mostrar(alvo) }, DEMORA)
}

export function instalarDicas() {
  if (typeof window === 'undefined' || window.__dicasInstaladas) return
  window.__dicasInstaladas = true
  const mouse = window.matchMedia?.('(hover: hover) and (pointer: fine)')

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || (mouse && !mouse.matches)) return
    aoEntrar(comDica(e.target))
  }, { passive: true })
  document.addEventListener('pointerout', (e) => {
    if (!alvoAtual) return
    if (e.relatedTarget instanceof Node && alvoAtual.contains(e.relatedTarget)) return
    esconder()
  }, { passive: true })
  // teclado: só o foco que aparece (Tab), não o do clique
  document.addEventListener('focusin', (e) => {
    const alvo = comDica(e.target)
    if (alvo && e.target.matches?.(':focus-visible')) aoEntrar(alvo)
  })
  document.addEventListener('focusout', esconder)
  document.addEventListener('pointerdown', esconder, { passive: true })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') esconder() })
  window.addEventListener('scroll', esconder, { passive: true, capture: true })
}
