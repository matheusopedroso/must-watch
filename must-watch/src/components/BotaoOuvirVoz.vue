<script setup>
/*
 * Botão redondo de "ouvir a voz" sobre a foto de um dublador: toca a primeira amostra em áudio
 * dele (pessoas/{id}.amostras, utils/amostrasVoz.js → primeiroAudio), com o anel do andamento.
 * Um som por vez no app inteiro (composables/useOuvirVoz.js).
 *   <BotaoOuvirVoz :amostra="primeiroAudio(complemento.amostras)" :nome="dublador.nome" />
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { useOuvirVoz } from '@/composables/useOuvirVoz'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  amostra: { type: Object, required: true }, // { c: caminho, a: link, d: duração, t: legenda }
  nome: { type: String, default: '' },
})

const voz = useOuvirVoz()
const ui = useUiStore()
const ativo = computed(() => voz.tocando.value === props.amostra.c)
const rotulo = computed(() => `${ativo.value ? 'Pausar' : 'Ouvir'} a voz de ${props.nome || 'quem dubla'}`)

async function alternar() {
  const ok = await voz.alternar(props.amostra.c, props.amostra.a)
  if (!ok) ui.avisar('Não deu para tocar este áudio agora.', { icone: 'aviso' })
}
</script>

<template>
  <button
    class="ouvir-voz d-flex flex-center radius-full"
    :class="{ ativo }"
    :style="{ '--andamento': ativo ? voz.andamento.value : 0 }"
    type="button"
    :aria-label="rotulo"
    :aria-pressed="ativo"
    :title="rotulo"
    @click.stop="alternar"
  >
    <IconeApp :nome="ativo ? 'pausar' : 'ouvir'" />
  </button>
</template>

<style scoped lang="scss">
// o anel: um conic-gradient com o andamento (0 a 1), atrás do círculo do botão
.ouvir-voz {
  --tamanho: 40px;
  width: var(--tamanho);
  height: var(--tamanho);
  padding: 0;
  border: 0;
  color: var(--cream);
  cursor: pointer;
  background:
    radial-gradient(closest-side, rgba(var(--ink-rgb), 0.82) calc(100% - 3px), transparent calc(100% - 2px)),
    conic-gradient(var(--gold) calc(var(--andamento) * 360deg), rgba(var(--cream-rgb), 0.24) 0);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
  transition: transform 0.2s, color 0.2s;

  :deep(svg) { width: 18px; height: 18px; }

  &:hover, &:focus-visible { transform: scale(1.08); color: var(--gold); outline: none; }
  &.ativo { color: var(--gold); }

  @media (max-width: 560px) {
    --tamanho: 32px;
    :deep(svg) { width: 16px; height: 16px; }
  }
}
</style>
