/*
 * Versão nova do app (deploy) já baixada pelo Service Worker, esperando para entrar.
 * Antes ela entrava sozinha no meio do uso (skipWaiting), e a aba aberta misturava arquivos da
 * versão velha com os da nova: telas quebrando ("revisaoDe is not a function", no Sentry).
 * Agora:
 *   - aparece a faixa "Tem versão nova" (components/app/AvisoVersaoNova.vue): tocar atualiza na hora
 *   - se a pessoa não tocar, a versão entra sozinha quando o app vai para segundo plano
 *     (trocou de app, bloqueou a tela): ninguém vê a recarga
 * main.js registra o Service Worker e liga tudo por aqui (prepararVersaoNova).
 */
import { ref } from 'vue'

const pronta = ref(false)
let aplicar = null

/* main.js: aplicarAtualizacao = o updateSW(true) do vite-plugin-pwa (troca o SW e recarrega) */
export function prepararVersaoNova(aplicarAtualizacao) {
  aplicar = aplicarAtualizacao
  pronta.value = true
}

export function atualizarAgora() {
  if (!aplicar) return
  pronta.value = false
  aplicar()
}

/* app em segundo plano com versão esperando: atualiza sem ninguém ver */
export function atualizarSeEscondido() {
  if (pronta.value && typeof document !== 'undefined' && document.visibilityState === 'hidden') atualizarAgora()
}

export const useVersaoNova = () => ({ pronta, atualizarAgora })
