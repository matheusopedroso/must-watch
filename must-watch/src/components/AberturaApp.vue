<script setup>
/*
 * Abertura do app (só na primeira carga da aba/sessão):
 *  1. Splash com o logo cobrindo a tela até a Início ficar pronta (carrossel com as
 *     artes baixadas) — no máximo MAX_SPLASH, para nunca travar. Em outra rota, sai logo.
 *  2. Ao sair, o chip "Olá, Fulano" com a foto da conta, embaixo, por alguns segundos.
 * Navegar dentro do app não mostra nada disso de novo. Robô de busca (utils/robo.js) não vê a
 * cortina: a captura do Google mostrava só o logo cobrindo a página.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import AvatarConta from '@/components/AvatarConta.vue'
import { ehRobo } from '@/utils/robo'

const MAX_SPLASH = 1500
const TEMPO_SAUDACAO = 3200
// o Firebase sobe depois da primeira tela (main.js): o "olá" espera a conta por até isto
const MAX_ESPERA_SAUDACAO = 5000
const CHAVE = 'mustwatch:abertura-vista'

const ui = useUiStore()
const conta = useContaStore()
const route = useRoute()
const router = useRouter()

const primeiraAbertura = (() => {
  // robô e visitante (a vitrine, que já vem pronta no HTML) não veem a cortina
  if (ehRobo() || !conta.acesso) return false
  try { return !sessionStorage.getItem(CHAVE) } catch { return true }
})()
const splash = ref(primeiraAbertura)
const saudacao = ref(false)

const primeiroNome = computed(() => String(conta.usuario?.nome || '').trim().split(/\s+/)[0] || '')

function saudar() {
  if (!conta.conectadoGoogle || !primeiroNome.value) return
  saudacao.value = true
  setTimeout(() => { saudacao.value = false }, TEMPO_SAUDACAO)
}

function encerrar() {
  if (!splash.value) return
  splash.value = false
  try { sessionStorage.setItem(CHAVE, '1') } catch { /* sem sessionStorage */ }
  // conta Google ainda não conferida: o "olá" vem quando ela chegar (depois disso, já é tarde)
  if (conta.verificada || !conta.pareceGoogle) return saudar()
  const limite = setTimeout(() => parar(), MAX_ESPERA_SAUDACAO)
  const parar = watch(() => conta.verificada, (ok) => {
    if (!ok) return
    parar()
    clearTimeout(limite)
    saudar()
  })
}

onMounted(async () => {
  if (!splash.value) return
  setTimeout(encerrar, MAX_SPLASH)
  await router.isReady()
  if (route.name !== 'home') setTimeout(encerrar, 250) // outra tela: só o tempo de montar
})
watch(() => ui.inicioPronto, (pronto) => { if (pronto) encerrar() })
</script>

<template>
  <Transition name="splash">
    <div v-if="splash" class="splash" aria-hidden="true">
      <img src="/must-watch-logo.svg" alt="" class="splash-logo" />
    </div>
  </Transition>

  <Transition name="chip">
    <div v-if="saudacao" class="saudacao" role="status">
      <span class="saudacao-foto"><AvatarConta /></span>
      <span>Olá, <b>{{ primeiroNome }}</b></span>
    </div>
  </Transition>
</template>

<style scoped>
.splash {
  position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center;
  background: radial-gradient(circle at 50% 40%, var(--ink-3) 0%, var(--ink) 65%);
}
.splash-logo { width: min(48vw, 220px); animation: pulsar 1.6s ease-in-out infinite; }
@keyframes pulsar { 0%, 100% { opacity: 0.85; transform: scale(1); } 50% { opacity: 1; transform: scale(1.03); } }
.splash-leave-active { transition: opacity 0.35s ease; }
.splash-leave-to { opacity: 0; }

.saudacao {
  position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 96px); z-index: 900; transform: translateX(-50%);
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px 8px 8px; border-radius: 999px;
  background: rgba(var(--ink-2-rgb), 0.92); border: 1px solid rgba(var(--cream-rgb), 0.14); color: var(--cream);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5); backdrop-filter: blur(10px);
  font-family: var(--ui); font-size: 14px; white-space: nowrap;
}
.saudacao b { font-weight: 800; }
.saudacao-foto { display: grid; place-items: center; width: 32px; height: 32px; overflow: hidden; border-radius: 50%; background: rgba(var(--cream-rgb), 0.08); }
@media (min-width: 761px) { .saudacao { bottom: 28px; } }
.chip-enter-active, .chip-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; }
.chip-enter-from, .chip-leave-to { opacity: 0; transform: translate(-50%, 12px); }
@media (prefers-reduced-motion: reduce) {
  .splash-logo { animation: none; }
  .chip-enter-active, .chip-leave-active { transition: opacity 0.2s; }
}
</style>
