<script setup>
/*
 * Admin → Auditoria: gera o índice de busca de dubladores (indices/dubladoresBusca),
 * usado pela tela de Busca. Lê a lista completa uma vez e grava 1 documento.
 * Rode depois de importações grandes para os nomes novos aparecerem na busca.
 */
import { ref } from 'vue'
import { gerarIndiceBuscaDubladoresFirebase } from '@/services/firebase'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const dubladores = useDubladoresStore()
const gerando = ref(false)
const total = ref(null)

async function gerar() {
  if (gerando.value) return
  gerando.value = true
  try {
    const lista = await dubladores.carregar(true)
    total.value = await gerarIndiceBuscaDubladoresFirebase(lista)
    ui.avisar(`Índice atualizado com ${total.value} dubladores ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível atualizar (${e?.message || e})`)
  } finally {
    gerando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Busca de dubladores</h2>
    <p class="texto">
      A Busca encontra dubladores por um índice num único documento (1 leitura por usuário por dia).
      Atualize depois de importar ou cadastrar muitos dubladores.
    </p>
    <p v-if="total !== null" class="texto">{{ total }} dubladores no índice.</p>
    <button class="btn-secundario" type="button" :disabled="gerando" @click="gerar">
      {{ gerando ? 'Atualizando…' : 'Atualizar índice' }}
    </button>
  </section>
</template>
