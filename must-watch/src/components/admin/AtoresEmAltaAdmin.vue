<script setup>
/*
 * Admin → Integrações e testes → "Em alta, com a voz de…": a faixa da Início é montada todo dia
 * às 5h30 (functions/atoresEmAlta.js). "Gerar agora" monta na hora (logo depois do deploy, ou
 * depois de cadastrar a dublagem de um ator em alta). Só chama o servidor ao tocar.
 */
import { ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const ocupado = ref(false)

async function gerar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const { atores } = await chamarFuncaoFirebase('atoresEmAltaAgora', {})
    try { localStorage.removeItem('mustwatch:atores-em-alta') } catch { /* sem armazenamento */ }
    ui.avisar(atores ? `${atores} atores em alta com voz cadastrada ✓` : 'Nenhum ator em alta tem dublagem cadastrada ainda')
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para gerar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Em alta, com a voz de…</h2>
    <p class="texto m-0">
      A faixa da Início com os atores em alta na semana (TMDB) e quem dá voz a eles no Brasil. Monta sozinha todo dia
      às 5h30; só entram os atores com dublagem cadastrada.
    </p>
    <button class="btn-secundario pequeno justify-self-start" type="button" :disabled="ocupado" @click="gerar">
      {{ ocupado ? 'Gerando…' : 'Gerar agora' }}
    </button>
  </section>
</template>

<style scoped>
.justify-self-start { justify-self: start; }
</style>
