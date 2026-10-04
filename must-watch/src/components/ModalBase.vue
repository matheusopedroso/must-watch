<script>
/* pilha compartilhada por todos os modais: o Esc fecha só o que está por cima */
const pilha = []
let abertos = 0
</script>

<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { useEventListener } from '@vueuse/core'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  camada: { type: Number, default: 200 }, // z-index: modais abertos por cima usam um número maior
  rotulo: { type: String, default: '' },
  largura: { type: String, default: '' }, // largura máxima (ex.: '680px'); padrão 480px
})
const emit = defineEmits(['fechar'])
const id = Symbol('modal')

function aoAbrir() {
  pilha.push(id)
  abertos++
  document.body.style.overflow = 'hidden' // trava a rolagem da página por trás
}
function aoFechar() {
  const i = pilha.indexOf(id)
  if (i < 0) return
  pilha.splice(i, 1)
  abertos--
  if (abertos <= 0) document.body.style.overflow = ''
}
watch(
  () => props.aberto,
  (v) => (v ? aoAbrir() : aoFechar()),
  { immediate: true },
)
onBeforeUnmount(aoFechar)

useEventListener(document, 'keydown', (e) => {
  if (e.key === 'Escape' && props.aberto && pilha[pilha.length - 1] === id) emit('fechar')
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="aberto" class="fundo" :style="{ zIndex: camada }" @click.self="emit('fechar')">
        <div class="folha" role="dialog" aria-modal="true" :aria-label="rotulo" :style="largura ? { maxWidth: largura } : undefined">
          <button class="fechar" aria-label="Fechar" @click="emit('fechar')">×</button>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fundo {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(10, 7, 4, 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.folha {
  position: relative;
  width: 100%;
  max-width: 480px;
  overflow-y: auto;
  max-height: 88vh;
  max-height: 88dvh;
  background: linear-gradient(180deg, var(--ink-2), var(--ink));
  border: 1px solid rgba(244, 237, 224, 0.12);
border-radius: 24px 24px 0 0;
padding: 32px 24px calc(32px + env(safe-area-inset-bottom));
  box-shadow: 0 -20px 70px rgba(0, 0, 0, 0.55);
}
.fechar {
  position: absolute;
top: 16px;
right: 16px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 0;
  background: rgba(244, 237, 224, 0.08);
  color: var(--cream);
font-size: 16px;
  line-height: 1;
  cursor: pointer;
  z-index: 3;
}
.fechar:hover {
  background: rgba(244, 237, 224, 0.18);
}

/* animação: o fundo esmaece e a folha sobe */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.25s ease;
}
.modal-enter-active .folha,
.modal-leave-active .folha {
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from .folha,
.modal-leave-to .folha {
  transform: translateY(28px);
}

@media (min-width: 720px) {
  .fundo {
    align-items: center;
  }
  .folha {
border-radius: 16px;
    max-height: 82vh;
    max-height: 82dvh;
  }
}
</style>
