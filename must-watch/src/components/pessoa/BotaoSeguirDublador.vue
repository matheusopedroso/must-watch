<script setup>
/*
 * "Seguir" na página do dublador: título novo no app com a voz dele vira aviso (Perfil → Avisos
 * e, com os avisos no celular ligados, notificação — functions/notificacoes.js). Fica na conta,
 * junto do que a pessoa acompanha (stores/acompanhamento.js). Precisa de conta Google, e o
 * plano tem um teto de dubladores seguidos (utils/planos.js). A lista fica em Perfil → Avisos.
 */
import { computed } from 'vue'
import { usePulo, vibrar } from '@/composables/useFeedback'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { avisoLimiteDubladores } from '@/utils/planos'

const props = defineProps({
  pessoa: { type: Object, required: true }, // { id, nome, foto }
})
const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const plano = usePlano()

const seguindo = computed(() => acompanhamento.estaSeguindoDublador(props.pessoa.id))
const pulou = usePulo(seguindo, 500)

async function clicar() {
  if (!(await ui.exigirLogin('lista', () => clicar()))) return
  if (!seguindo.value && plano.atingiu('dubladores', acompanhamento.listaDubladoresSeguidos().length)) {
    ui.avisar(avisoLimiteDubladores(plano.plano.value))
    return
  }
  vibrar()
  const agora = acompanhamento.alternarSeguirDublador(props.pessoa)
  ui.avisar(agora
    ? `Seguindo ${props.pessoa.nome} ✓ — título novo com essa voz aparece em Avisos`
    : `Deixou de seguir ${props.pessoa.nome}`)
}
</script>

<template>
  <button
    class="btn contorno radius-md smaller seguir d-inline-flex align-center gap-sx"
    :class="{ on: seguindo, pulou }"
    type="button"
    :aria-pressed="seguindo"
    :title="seguindo ? 'Seguindo — tocar para deixar de seguir' : 'Avisar quando entrar título novo com essa voz'"
    @click="clicar"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
    {{ seguindo ? 'Seguindo' : 'Seguir' }}
  </button>
</template>

<style scoped>
.seguir { min-height: 40px; }
.seguir svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.seguir.on { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.seguir.on svg path:first-child { fill: var(--gold); }
</style>
