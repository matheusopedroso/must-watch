<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { useEventListener } from '@vueuse/core'

// Texto longo em tela cheia (biografia de pessoa, descrição de estúdio). O slot vem antes do texto
// (a ficha do estúdio que não coube no cartão do topo). O corpo NÃO se chama .conteudo: é a classe do
// miolo das páginas (com margens laterais), que apertava o texto aqui dentro.
// Fecha no ×, no Esc e clicando fora; trava a rolagem da página enquanto aberto.
const props = defineProps({
  aberto: { type: Boolean, default: false },
  rotulo: { type: String, default: 'Biografia' },
  titulo: { type: String, required: true },
  texto: { type: String, default: '' },
})
const emit = defineEmits(['fechar'])

watch(
  () => props.aberto,
  (aberto) => { document.body.style.overflow = aberto ? 'hidden' : '' },
)
onBeforeUnmount(() => {
  if (props.aberto) document.body.style.overflow = ''
})
useEventListener(window, 'keydown', (e) => {
  if (e.key === 'Escape' && props.aberto) emit('fechar')
})
</script>

<template>
  <div v-if="aberto" class="modal-biografia" role="presentation" @click.self="emit('fechar')">
    <section class="card" role="dialog" aria-modal="true" aria-labelledby="titulo-biografia">
      <header class="cabecalho">
        <div>
          <span class="rotulo">{{ rotulo }}</span>
          <h2 id="titulo-biografia">{{ titulo }}</h2>
        </div>
        <button class="fechar" type="button" :aria-label="`Fechar ${rotulo.toLowerCase()}`" title="Fechar" @click="emit('fechar')">×</button>
      </header>
      <div class="corpo">
        <slot />
        <p v-if="texto">{{ texto }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.modal-biografia {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(var(--veu-rgb), 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.card {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%); /* a mesma largura dos outros modais da pessoa (Perfil profissional: ModalBase 560px) */
  max-height: min(78vh, 720px);
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(var(--ink-2-rgb), 0.98), rgba(var(--ink-rgb), 0.98));
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.58);
}
.cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 24px 16px;
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.08);
}
.rotulo {
  display: block;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}
h2 {
  margin: 0;
  font-family: var(--display);
  font-size: clamp(1.5rem, 3vw, 2rem);
  line-height: 1;
}
.fechar {
  width: 38px;
  height: 38px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  border-radius: 50%;
  background: rgba(var(--cream-rgb), 0.05);
  color: var(--cream);
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}
.fechar:hover {
  background: rgba(var(--cream-rgb), 0.1);
}
.corpo {
  flex: 1 1 auto;
  min-height: 0;
  padding: 24px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}
.corpo p {
  margin: 0;
  color: rgba(var(--cream-rgb), 0.84);
  font-size: 0.75rem;
  line-height: 1.8;
  white-space: pre-line;
}
@media (max-width: 560px) {
  .modal-biografia {
    padding: 16px;
  }
  .card {
    width: 100%;
    max-height: 86vh;
  }
  .cabecalho,
  .corpo {
    padding: 16px;
  }
  .corpo p {
    line-height: 1.72;
  }
}
</style>
