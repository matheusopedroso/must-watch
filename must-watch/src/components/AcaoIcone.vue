<script setup>
/*
 * Ação discreta: ícone redondo + rótulo embaixo (topo das páginas de título,
 * temporada, episódio). Vira link (<a>) quando recebe `href`.
 *   <AcaoIcone rotulo="Assistido" :ativa="visto" @click="..."><svg .../></AcaoIcone>
 */
defineProps({
  rotulo: { type: String, required: true },
  ativa: { type: Boolean, default: false },     // estado ligado (ex.: assistido): círculo verde-água
  href: { type: String, default: '' },          // link externo
  disabled: { type: Boolean, default: false },
  titulo: { type: String, default: '' },        // dica ao passar o mouse
})
defineEmits(['click'])
</script>

<template>
  <a
    v-if="href"
    class="acao"
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    :title="titulo || rotulo"
  >
    <span class="acao-icone" aria-hidden="true"><slot /></span>
    <span class="acao-rotulo">{{ rotulo }}</span>
  </a>
  <button
    v-else
    class="acao"
    :class="{ ativa }"
    type="button"
    :disabled="disabled"
    :aria-pressed="ativa"
    :title="titulo || rotulo"
    @click="$emit('click', $event)"
  >
    <span class="acao-icone" aria-hidden="true"><slot /></span>
    <span class="acao-rotulo">{{ rotulo }}</span>
  </button>
</template>

<style scoped>
.acao {
  display: grid; justify-items: center; align-content: start; gap: 6px; width: 76px; padding: 0; border: 0;
  background: none; color: var(--muted); font-family: var(--ui); text-decoration: none; cursor: pointer;
}
.acao-icone {
  display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%;
  background: rgba(244, 237, 224, 0.1); color: var(--cream); transition: background 0.2s, color 0.2s;
}
.acao-icone :deep(svg) { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.acao-rotulo { font-size: 11px; font-weight: 600; line-height: 1.25; text-align: center; }
.acao:hover .acao-icone, .acao:focus-visible .acao-icone { background: rgba(244, 237, 224, 0.18); }
.acao:focus-visible { outline: none; }
.acao.ativa .acao-icone { background: var(--teal); color: #08201d; }
.acao.ativa .acao-rotulo { color: var(--teal); }
.acao:disabled { opacity: 0.6; cursor: default; }
</style>
