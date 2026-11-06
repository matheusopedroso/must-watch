<script setup>
/*
 * Ação discreta: ícone redondo + rótulo embaixo (topo das páginas de título,
 * temporada, episódio). Vira link (<a>) quando recebe `href`.
 *   <AcaoIcone rotulo="Assistido" :ativa="visto" @click="..."><svg aria-hidden="true" .../></AcaoIcone>
 * `curto`: o rótulo no celular, quando o normal não cabe na coluna (~60px) numa palavra só —
 * "Compartilhar" virava "Compar-tilhar". O nome inteiro continua na dica (title).
 */
import { computed } from 'vue'
import { usePulo, vibrar } from '@/composables/useFeedback'

const props = defineProps({
  rotulo: { type: String, required: true },
  ativa: { type: Boolean, default: false },     // estado ligado (ex.: assistido): círculo verde-água
  href: { type: String, default: '' },          // link externo
  disabled: { type: Boolean, default: false },
  carregando: { type: Boolean, default: false }, // ação no servidor: giro no lugar do ícone
  titulo: { type: String, default: '' },        // dica ao passar o mouse
  curto: { type: String, default: '' },         // rótulo do celular (ex.: "Enviar" no lugar de "Compartilhar")
})
const emit = defineEmits(['click'])

// microinterações: "pulo" do círculo ao ligar e um toque de vibração no clique
const pulou = usePulo(computed(() => props.ativa))
function clicar(evento) {
  vibrar()
  emit('click', evento)
}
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
    <span class="acao-rotulo" :class="{ 'tem-curto': curto }"><span class="rotulo-longo">{{ rotulo }}</span><span v-if="curto" class="rotulo-curto">{{ curto }}</span></span>
  </a>
  <button
    v-else
    class="acao"
    :class="{ ativa, pulou }"
    type="button"
    :disabled="disabled || carregando"
    :aria-pressed="ativa"
    :title="titulo || rotulo"
    :aria-busy="carregando"
    @click="clicar"
  >
    <span class="acao-icone" aria-hidden="true"><span v-if="carregando" class="giro" /><slot v-else /></span>
    <span class="acao-rotulo" :class="{ 'tem-curto': curto }"><span class="rotulo-longo">{{ rotulo }}</span><span v-if="curto" class="rotulo-curto">{{ curto }}</span></span>
  </button>
</template>

<style scoped>
.acao {
  display: grid; justify-items: center; align-content: start; gap: 8px; width: 76px; padding: 0; border: 0;
  background: none; color: var(--muted); font-family: var(--ui); text-decoration: none; cursor: pointer;
}
.acao-icone {
  display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%;
  background: rgba(var(--cream-rgb), 0.1); color: var(--cream); transition: background 0.2s, color 0.2s;
}
.acao-icone :deep(svg) { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
/* o rótulo quebra só entre palavras (sem hífen: "Compar-tilhar" parecia erro); a palavra longa
   tem o `curto` no celular. Quebrar no meio da palavra fica só como último recurso, com o texto
   bem maior (Aparência → Tamanho do texto), para não invadir o vizinho */
.acao-rotulo { max-width: 100%; font-size: var(--texto-min); font-weight: 600; line-height: 1.25; text-align: center; overflow-wrap: anywhere; }
.rotulo-curto { display: none; }
@media (max-width: 560px) {
  .tem-curto .rotulo-longo { display: none; }
  .tem-curto .rotulo-curto { display: inline; }
}
.acao:hover .acao-icone, .acao:focus-visible .acao-icone { background: rgba(var(--cream-rgb), 0.18); }
.acao:focus-visible { outline: none; }
.acao.ativa .acao-icone { background: var(--teal); color: var(--sobre-teal); }
.acao.ativa .acao-rotulo { color: var(--teal); }
.acao:disabled { opacity: 0.6; cursor: default; }
.acao.pulou .acao-icone { animation: pulo-acao 0.32s ease-out; }
@keyframes pulo-acao {
  0% { transform: scale(1); }
  40% { transform: scale(1.18); }
  70% { transform: scale(0.95); }
  100% { transform: scale(1); }
}
/* o ✓ se "desenha" ao ligar */
.acao.pulou .acao-icone :deep(path) { stroke-dasharray: 100; animation: desenhar 0.4s ease-out; }
@keyframes desenhar { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .acao.pulou .acao-icone, .acao.pulou .acao-icone :deep(path) { animation: none; }
}
.acao[aria-busy='true']::before { display: none; } /* aqui o giro fica dentro do círculo */
.acao-icone .giro { --giro-tamanho: 16px; }
</style>
