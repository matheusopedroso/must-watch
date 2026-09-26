<script setup>
import { useUiStore } from '@/stores/ui'
const ui = useUiStore()
</script>

<template>
  <Teleport to="body">
    <Transition name="aviso">
      <div v-if="ui.avisoVisivel" class="aviso" role="status">{{ ui.aviso }}</div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.aviso {
  position: fixed;
  left: 50%;
  bottom: calc(92px + env(safe-area-inset-bottom));
  z-index: 400;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 40px);
  text-align: center;
  background: linear-gradient(180deg, var(--gold), #d9a63a);
  color: #231803;
  font-size: 12.5px;
  font-weight: 700;
  padding: 12px 20px;
  border-radius: 999px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  pointer-events: none;
}
.aviso-enter-active,
.aviso-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(12px);
}
</style>
