<script>
/*
 * Pilha compartilhada por todos os modais: o Esc e o "voltar" fecham só o de cima.
 * Cada item: { id, fechar }.
 */
const pilha = []
let abertos = 0
let sequencia = 0

/*
 * Botão/gesto "voltar" do celular com modal aberto: fecha o modal em vez de sair da
 * página. Sem mexer no histórico (pushState/back brigavam com o roteador: um modal
 * fechando desfazia a navegação seguinte e outro modal abria e fechava na hora).
 * Como funciona: um "popstate" (voltar do navegador) marca a navegação; o guarda do
 * roteador a cancela se houver modal aberto (o roteador repõe a URL) e fecha o de cima.
 * Cliques em links (router.push) não passam pelo popstate e seguem normalmente.
 */
let instalado = false
let veioDoVoltar = false
function instalarVoltar(router) {
  if (instalado || !router) return
  instalado = true
  // a marca vale só para a navegação que o próprio popstate dispara (logo em seguida);
  // a reposição de URL feita pelo roteador também gera popstate, e não pode ficar valendo
  let limpar = null
  window.addEventListener('popstate', () => {
    veioDoVoltar = true
    clearTimeout(limpar)
    limpar = setTimeout(() => { veioDoVoltar = false }, 400)
  })
  router.beforeEach(() => {
    const voltar = veioDoVoltar
    veioDoVoltar = false
    if (!voltar || !pilha.length) return true
    pilha[pilha.length - 1].fechar()
    return false
  })
}
</script>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useEventListener } from '@vueuse/core'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  camada: { type: Number, default: 200 }, // z-index: modais abertos por cima usam um número maior
  rotulo: { type: String, default: '' },
  largura: { type: String, default: '' }, // largura máxima (ex.: '680px'); padrão 480px
})
const emit = defineEmits(['fechar'])
const id = `modal-${++sequencia}`
instalarVoltar(useRouter())

function aoAbrir() {
  if (pilha.some((m) => m.id === id)) return
  pilha.push({ id, fechar: () => emit('fechar') })
  abertos++
  document.body.style.overflow = 'hidden' // trava a rolagem da página por trás
}
function aoFechar() {
  const i = pilha.findIndex((m) => m.id === id)
  if (i < 0) return
  pilha.splice(i, 1)
  abertos--
  if (abertos <= 0) document.body.style.overflow = ''
}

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
  if (e.key === 'Escape' && props.aberto && pilha[pilha.length - 1]?.id === id) emit('fechar')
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
