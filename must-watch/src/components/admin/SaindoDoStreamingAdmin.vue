<script setup>
/*
 * Admin → Sistema → Integrações → "Saindo do streaming": a faixa da Início é montada toda segunda
 * às 6h10 (functions/saindoDoStreaming.js), com a cota da Streaming Availability (~10 consultas).
 * "Atualizar agora" monta na hora (logo depois do deploy). Só chama o servidor ao tocar.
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
    ui.avisar(`${plural(r?.titulos || 0, 'título sai', 'títulos saem')} nos próximos 30 dias (${plural(r?.consultas || 0, 'consulta', 'consultas')}) ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para atualizar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Saindo do streaming</h2>
    <p class="texto m-0">
      A faixa da Início com o que sai da Netflix, do Prime Video, da HBO Max… nos próximos 30 dias, cruzada no aparelho
      com o Quero ver e as listas de cada um. Atualiza sozinha toda segunda às 6h10, com a cota da Streaming
      Availability (cerca de 10 consultas).
    </p>
    <button class="btn-secundario pequeno justify-self-start" type="button" :disabled="ocupado" @click="atualizar">
      {{ ocupado ? 'Atualizando…' : 'Atualizar agora' }}
    </button>
  </section>
</template>
