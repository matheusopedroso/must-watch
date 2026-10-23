<script setup>
/*
 * Faixa "Tem versão nova": o Service Worker baixou um deploy novo e está esperando
 * (composables/useVersaoNova.js). Tocar atualiza na hora; "Depois" esconde, e a versão entra
 * sozinha quando o app for para segundo plano.
 */
import { ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { useVersaoNova } from '@/composables/useVersaoNova'

const { pronta, atualizarAgora } = useVersaoNova()
const depois = ref(false)
</script>

<template>
  <Transition name="faixa">
    <div v-if="pronta && !depois" class="versao-nova d-flex align-center gap-sx p-sx radius-default" role="status">
      <IconeApp nome="sincronizar" class="icone" />
      <span class="texto">Tem versão nova do Must Watch.</span>
      <button class="btn primary radius-md smaller" type="button" @click="atualizarAgora">Atualizar</button>
      <button class="depois" type="button" aria-label="Atualizar depois" @click="depois = true">Depois</button>
    </div>
  </Transition>
</template>

<style scoped>
/* na base da tela, acima da navegação; discreta (não bloqueia nada) */
.versao-nova {
  position: fixed; bottom: calc(env(safe-area-inset-bottom, 0px) + 88px); left: 50%; z-index: 940; transform: translateX(-50%);
  width: min(480px, calc(100vw - 32px));
  background: rgb(30, 24, 16); border: 1px solid rgba(var(--gold-rgb), 0.4); color: var(--cream);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
  font-family: var(--ui); font-size: 13px; font-weight: 700;
}
.icone { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.texto { flex: 1; min-width: 0; }
.depois { border: 0; background: none; color: var(--muted); font: inherit; font-weight: 600; cursor: pointer; padding: 0 8px; }
.faixa-enter-active, .faixa-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.faixa-enter-from, .faixa-leave-to { opacity: 0; transform: translate(-50%, 10px); }
@media (prefers-reduced-motion: reduce) { .faixa-enter-active, .faixa-leave-active { transition: opacity 0.2s; } }
</style>
