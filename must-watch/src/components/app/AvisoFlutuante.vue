<script setup>
/*
 * O cartão flutuante dos avisos do app (instalar, novo endereço): no celular, acima da barra de
 * baixo; no computador, no canto, sem cobrir o meio. Ícone, título e texto; o resto por slot.
 *   <AvisoFlutuante :aberto titulo texto>
 *     (conteúdo extra)
 *     <template #acoes><button class="agora-nao">…</button><button class="btn-principal">…</button></template>
 *   </AvisoFlutuante>
 */
import { useId } from 'vue'

defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, required: true },
  texto: { type: String, default: '' },
})
const idTitulo = useId()
</script>

<template>
  <Transition name="aviso-flutuante">
    <aside v-if="aberto" class="aviso-flutuante radius-default d-grid gap-sx p-default" :aria-labelledby="idTitulo">
      <div class="d-flex align-center gap-default">
        <img class="icone radius-sx" src="/icon-192.png" alt="" width="48" height="48" />
        <div class="textos d-grid">
          <strong :id="idTitulo">{{ titulo }}</strong>
          <span v-if="texto">{{ texto }}</span>
        </div>
      </div>
      <slot />
      <div class="d-flex justify-end align-center gap-sx">
        <slot name="acoes" />
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.aviso-flutuante {
  position: fixed;
  z-index: 54; /* abaixo da barra de navegação (55) */
  left: 16px;
  right: 16px;
  bottom: calc(env(safe-area-inset-bottom) + 88px);
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background: var(--ink); /* opaco: o texto da página não pode aparecer por trás */
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
}
@media (min-width: 761px) {
  .aviso-flutuante { left: auto; right: 24px; bottom: 24px; width: 400px; }
}
.icone { flex: 0 0 48px; }
.textos { flex: 1; min-width: 0; }
.textos strong { font-family: var(--display); font-size: 1rem; }
.textos span { color: var(--muted); font-size: 0.75rem; line-height: 1.5; }
/* "Agora não" discreto: o destaque é a ação principal */
:slotted(.agora-nao) {
  min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; background: none; color: var(--muted);
  font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; cursor: pointer;
}
:slotted(.agora-nao:hover) { color: var(--cream); background: rgba(var(--cream-rgb), 0.06); }
.aviso-flutuante-enter-active, .aviso-flutuante-leave-active { transition: opacity 0.25s ease, translate 0.25s ease; }
.aviso-flutuante-enter-from, .aviso-flutuante-leave-to { opacity: 0; translate: 0 16px; }
@media (prefers-reduced-motion: reduce) {
  .aviso-flutuante-enter-active, .aviso-flutuante-leave-active { transition: none; }
}
/* celular: acima do botão "Mais" (MenuMais), que fica logo acima da barra */
@media (max-width: 760px) { .aviso-flutuante { bottom: calc(env(safe-area-inset-bottom) + 152px); } }
</style>
