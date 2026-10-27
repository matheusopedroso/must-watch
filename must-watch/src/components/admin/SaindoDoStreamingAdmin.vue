<script setup>
/*
 * Admin → Sistema → Integrações → "Saindo e chegando no streaming": as saídas (faixa da Início)
 * são montadas toda segunda às 6h10 e as chegadas todo dia às 6h20 (functions/saindoDoStreaming.js),
 * com a cota da Streaming Availability. "Atualizar agora" roda as duas na hora (logo depois do
 * deploy). Só chama o servidor ao tocar.
 */
import { ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { esquecerSaindoDoStreaming } from '@/repositorios/indices'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const ocupado = ref(false)

async function atualizar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await chamarFuncaoFirebase('saindoDoStreamingAgora', {})
    if (r?.pulou) {
      ui.avisar('A cota do mês está baixa: ficou o índice anterior.', { icone: 'aviso' })
      return
    }
    esquecerSaindoDoStreaming()
    ui.avisar(`${plural(r?.titulos || 0, 'título sai', 'títulos saem')} nos próximos 30 dias e ${plural(r?.chegadas || 0, 'chegou', 'chegaram')} na última semana (${plural(r?.consultas || 0, 'consulta', 'consultas')}) ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para atualizar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Saindo e chegando no streaming</h2>
    <p class="texto m-0">
      O que sai da Netflix, do Prime Video, da HBO Max… nos próximos 30 dias (faixa da Início e aviso) e o que entrou
      nesses catálogos na última semana (aviso), cruzados no aparelho com o Quero ver e as listas de cada um. As saídas
      atualizam toda segunda às 6h10 e as chegadas todo dia às 6h20, com a cota da Streaming Availability (cerca de
      90 consultas por mês).
    </p>
    <button class="btn-secundario pequeno justify-self-start" type="button" :disabled="ocupado" @click="atualizar">
      {{ ocupado ? 'Atualizando…' : 'Atualizar agora' }}
    </button>
  </section>
</template>
