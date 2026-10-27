<script setup>
/*
 * Aviso de conexão: sem internet, uma faixa discreta no topo avisa que o app está mostrando o
 * que já foi visto (cache de imagens/consultas e dados da conta) e que o que for marcado fica no
 * aparelho. Quando a conexão volta, sobe na hora o que ficou pendente (services/pendentesSincronia.js:
 * histórico, episódios, listas, séries acompanhadas, avaliações), a faixa some e o aviso conta.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { sincronizarPendentes } from '@/services/pendentesSincronia'

const ui = useUiStore()
const offline = ref(typeof navigator !== 'undefined' && navigator.onLine === false)

const aoCair = () => { offline.value = true }
const aoVoltar = async () => {
  if (!offline.value) return
  offline.value = false
  const subiram = await sincronizarPendentes()
  ui.avisar(subiram ? `Conexão de volta · ${subiram === 1 ? '1 alteração sincronizada' : `${subiram} alterações sincronizadas`} ✓` : 'Conexão de volta ✓')
}

onMounted(() => {
  window.addEventListener('offline', aoCair)
  window.addEventListener('online', aoVoltar)
})
onBeforeUnmount(() => {
  window.removeEventListener('offline', aoCair)
  window.removeEventListener('online', aoVoltar)
})
</script>

<template>
  <Transition name="faixa">
    <div v-if="offline" class="sem-conexao" role="status">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 8.5a15 15 0 0 1 20 0" /><path d="M5.5 12a10 10 0 0 1 13 0" /><path d="M9 15.5a5 5 0 0 1 6 0" />
        <path d="M12 19h.01" /><path d="m3 3 18 18" />
      </svg>
      Sem conexão · o que você marcar sobe quando voltar
    </div>
  </Transition>
</template>

<style scoped>
.sem-conexao {
  position: fixed; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; z-index: 950; transform: translateX(-50%);
  display: inline-flex; align-items: center; gap: 8px; max-width: calc(100vw - 24px);
  padding: 8px 16px; border-radius: 999px; white-space: nowrap;
  background: rgba(var(--ink-2-rgb), 0.94); border: 1px solid rgba(var(--erro-rgb), 0.45); color: #f0c2b7;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45); backdrop-filter: blur(10px);
  font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.sem-conexao svg { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.faixa-enter-active, .faixa-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.faixa-enter-from, .faixa-leave-to { opacity: 0; transform: translate(-50%, -10px); }
@media (prefers-reduced-motion: reduce) { .faixa-enter-active, .faixa-leave-active { transition: opacity 0.2s; } }
</style>
