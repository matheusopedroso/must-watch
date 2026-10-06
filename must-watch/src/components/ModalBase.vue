<script>
/* pilha compartilhada por todos os modais: o Esc (e o "voltar") fecha só o que está por cima */
const pilha = []
let abertos = 0
let sequencia = 0
</script>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import { useEventListener } from '@vueuse/core'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  camada: { type: Number, default: 200 }, // z-index: modais abertos por cima usam um número maior
  rotulo: { type: String, default: '' },
  largura: { type: String, default: '' }, // largura máxima (ex.: '680px'); padrão 480px
})
const emit = defineEmits(['fechar'])
const id = `modal-${++sequencia}`

/*
 * Botão/gesto "voltar" do celular: ao abrir, o modal ganha uma entrada no histórico
 * (sem mudar a URL; mantém o estado do vue-router). O "voltar" consome essa entrada e
 * fecha o modal, em vez de sair da página. Fechando pelo ×, fundo ou Esc, a entrada
 * é desfeita para o histórico não acumular.
 */
let fechouPeloVoltar = false
function aoAbrir() {
  pilha.push(id)
  abertos++
  document.body.style.overflow = 'hidden' // trava a rolagem da página por trás
  fechouPeloVoltar = false
  history.pushState({ ...(history.state || {}), modal: id }, '')
}
function aoFechar() {
  const i = pilha.indexOf(id)
  if (i < 0) return
  pilha.splice(i, 1)
  abertos--
  if (abertos <= 0) document.body.style.overflow = ''
  if (!fechouPeloVoltar && history.state?.modal === id) history.back()
}
useEventListener(window, 'popstate', () => {
  if (props.aberto && pilha[pilha.length - 1] === id && history.state?.modal !== id) {
    fechouPeloVoltar = true
    emit('fechar')
  }
})

/* arrastar para baixo fecha (celular): só puxando com o conteúdo no topo */
const folha = ref(null)
const arraste = ref(0)
let inicioY = null
function tocar(e) {
  inicioY = folha.value?.scrollTop > 0 ? null : e.touches[0].clientY
}
function mover(e) {
  if (inicioY === null) return
  arraste.value = Math.max(0, e.touches[0].clientY - inicioY)
}
function soltar() {
  if (arraste.value > 110) emit('fechar')
  arraste.value = 0
  inicioY = null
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
        <div
          ref="folha"
          class="folha"
          :class="{ arrastando: arraste > 0 }"
          role="dialog"
          aria-modal="true"
          :aria-label="rotulo"
          :style="{ ...(largura ? { maxWidth: largura } : {}), ...(arraste ? { transform: `translateY(${arraste}px)` } : {}) }"
          @touchstart.passive="tocar"
          @touchmove.passive="mover"
          @touchend="soltar"
          @touchcancel="soltar"
        >
          <span class="alca" aria-hidden="true"></span>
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

/* alça de arrastar (só no celular, onde a folha vem de baixo) */
.alca {
  position: absolute; top: 8px; left: 50%; width: 40px; height: 4px; transform: translateX(-50%);
  border-radius: 999px; background: rgba(244, 237, 224, 0.25);
}
.folha.arrastando { transition: none !important; }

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
  transform: translateY(100%); /* celular: sobe da borda de baixo */
}

@media (min-width: 720px) {
  .fundo {
    align-items: center;
  }
  .alca { display: none; }
  .modal-enter-from .folha,
  .modal-leave-to .folha { transform: translateY(28px); }
  .folha {
border-radius: 16px;
    max-height: 82vh;
    max-height: 82dvh;
  }
}
</style>
