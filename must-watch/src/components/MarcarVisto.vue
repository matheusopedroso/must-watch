<script setup>
/* Avaliação global usada pelo olho dos pôsteres: escolhe "hoje" ou "antes" e dá a nota */
import AvaliacaoEstrelas from './AvaliacaoEstrelas.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

const historico = useHistoricoStore()
const ui = useUiStore()

function confirmar(nota, quando) {
  const midia = ui.midiaParaMarcar
  if (!midia) return
  historico.marcar(midia, quando, nota)
  ui.fecharMarcarVisto()
  ui.avisar('Salvo em Assistidos ✓')
}
</script>

<template>
  <AvaliacaoEstrelas
    :aberto="Boolean(ui.midiaParaMarcar)"
    :titulo="ui.midiaParaMarcar?.titulo ?? ''"
    escolher-quando
    @confirmar="confirmar"
    @fechar="ui.fecharMarcarVisto()"
  />
</template>
