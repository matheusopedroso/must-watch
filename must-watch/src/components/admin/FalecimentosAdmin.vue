<script setup>
/*
 * Admin → Tema e integrações → "Falecimentos (Wikidata)": a rotina de segunda às 8h
 * (functions/falecimentos.js) confere quem tem o código do Wikidata guardado. "Conferir" mostra o
 * que ela faria agora, sem gravar; "Marcar agora" grava e manda o aviso. Só chama o servidor ao tocar.
 */
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const ocupado = ref('')
const resultado = ref(null)

async function rodar(gravar) {
  if (ocupado.value) return
  ocupado.value = gravar ? 'marcar' : 'conferir'
  try {
    resultado.value = await chamarFuncaoFirebase('falecimentosAgora', { gravar })
    if (gravar) ui.avisar(`${resultado.value.marcados.length} marcados como falecidos ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para conferir agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Falecimentos (Wikidata)</h2>
    <p class="texto m-0">
      Toda segunda às 8h, confere no Wikidata quem tem o código guardado (vem do "Completar dubladores"). Só marca como falecido
      sozinho quando o Wikidata confirma que é a mesma pessoa (o código do TMDB, ou o nome e a ocupação de dublador); o resto chega
      como aviso para você conferir.
    </p>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="rodar(false)">{{ ocupado === 'conferir' ? 'Conferindo…' : 'Conferir (não grava)' }}</button>
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="rodar(true)">{{ ocupado === 'marcar' ? 'Marcando…' : 'Marcar agora' }}</button>
    </div>
    <div v-if="resultado" class="d-grid gap-sx resultado">
      <span>{{ resultado.conferidas }} pessoas com o código do Wikidata conferidas.</span>
      <span v-if="!resultado.marcados.length && !resultado.conferir.length">Nenhum falecimento novo ✓</span>
      <span v-for="p in resultado.marcados" :key="`m-${p.id}`">
        Falecido: <RouterLink :to="{ name: 'ator', params: { id: p.id } }">{{ p.nome }}</RouterLink><template v-if="p.data"> ({{ p.data }})</template>
      </span>
      <span v-for="p in resultado.conferir" :key="`c-${p.id}`">
        Para conferir: <RouterLink :to="{ name: 'ator', params: { id: p.id } }">{{ p.nome }}</RouterLink> (o Wikidata não confirmou que é a mesma pessoa)
      </span>
    </div>
  </section>
</template>

<style scoped>
.resultado { color: var(--muted); font-size: 0.7812rem; }
.resultado a { color: var(--gold); }
</style>
