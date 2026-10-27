<script setup>
/*
 * Modal de confirmação do app (no lugar do confirm() do navegador).
 * Montado uma vez no App.vue; qualquer tela chama:
 *   if (!(await ui.confirmar({ grupo: 'Dublador', titulo: 'Desativar?', mensagem: '…', confirmar: 'Desativar', perigo: true }))) return
 * Esc ou clique fora = cancelar. O foco começa no cartão (Enter não confirma sem querer).
 */
import { nextTick, ref, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const cartao = ref(null)

watch(() => ui.confirmacao, async (c) => {
  if (!c) return
  await nextTick()
  // o foco entra no cartão (não num botão): Enter não confirma sem querer e nenhum botão abre
  // com o anel do teclado; o Tab segue para Cancelar e Confirmar
  cartao.value?.focus()
})

useEventListener('keydown', (e) => {
  if (ui.confirmacao && e.key === 'Escape') ui.responderConfirmacao(false)
})
</script>

<template>
  <Transition name="confirmacao">
    <div
      v-if="ui.confirmacao"
      class="confirmacao"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirmacao-titulo"
      aria-describedby="confirmacao-mensagem"
      @click.self="ui.responderConfirmacao(false)"
    >
      <section ref="cartao" class="cartao" tabindex="-1">
        <div class="icone" :class="{ perigo: ui.confirmacao.perigo }" aria-hidden="true">!</div>
        <span v-if="ui.confirmacao.grupo" class="grupo">{{ ui.confirmacao.grupo }}</span>
        <h2 id="confirmacao-titulo">{{ ui.confirmacao.titulo }}</h2>
        <p v-if="ui.confirmacao.mensagem" id="confirmacao-mensagem">{{ ui.confirmacao.mensagem }}</p>
        <div class="acoes">
          <button class="btn muted radius-md medium" type="button" @click="ui.responderConfirmacao(false)">
            {{ ui.confirmacao.cancelar }}
          </button>
          <button class="btn radius-md medium" :class="ui.confirmacao.perigo ? 'danger' : 'primary'" type="button" @click="ui.responderConfirmacao(true)">
            {{ ui.confirmacao.confirmar }}
          </button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.confirmacao {
  position: fixed; inset: 0; z-index: 1000; /* acima de qualquer modal (o maior usa 500) */ display: grid; place-items: center; padding: 24px;
  background: rgba(var(--veu-rgb), 0.78); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
}
.cartao {
  outline: none; /* recebe o foco ao abrir (tabindex -1), sem anel */
  width: min(480px, 100%); padding: 32px; border: 1px solid rgba(var(--cream-rgb), 0.12); border-radius: 16px;
  background: linear-gradient(180deg, rgba(var(--ink-2-rgb), 0.98), rgba(var(--ink-rgb), 0.98));
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.58);
}
.icone {
  width: 40px; height: 40px; display: grid; place-items: center; margin-bottom: 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.16); border-radius: 50%; color: var(--gold); font-weight: 800;
}
.icone.perigo { color: var(--erro); border-color: rgba(var(--erro-rgb), 0.4); }
.grupo {
  font-family: var(--ui); font-size: 12px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted);
}
h2 { margin: 8px 0 16px; font-family: var(--display); font-size: 32px; line-height: 1.05; overflow-wrap: anywhere; }
p { margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.7; white-space: pre-line; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px; }

.confirmacao-enter-active, .confirmacao-leave-active { transition: opacity 0.18s ease; }
.confirmacao-enter-active .cartao, .confirmacao-leave-active .cartao { transition: transform 0.18s ease; }
.confirmacao-enter-from, .confirmacao-leave-to { opacity: 0; }
.confirmacao-enter-from .cartao, .confirmacao-leave-to .cartao { transform: translateY(8px) scale(0.98); }

@media (max-width: 560px) {
  .cartao { padding: 24px; }
  h2 { font-size: 26px; }
  .acoes { flex-direction: column-reverse; }
  .acoes .btn { width: 100%; justify-content: center; }
}
</style>
