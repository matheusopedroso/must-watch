<script setup>
/*
 * Vozes adicionais da prévia ("Outras vozes" da ficha, "Vozes adicionais" da wiki): o admin escolhe quais
 * entram (utils/vozesAdicionais.js). Quem já está na obra aparece com ✓ e não conta de novo.
 */
import Carregando from '@/components/Carregando.vue'

defineProps({
  vozes: { type: Array, default: () => [] },   // as visíveis: [{ id, nome, corrigidoDe, marcada, ja }]
  escolhidas: { type: Number, default: 0 },
  novas: { type: Number, default: 0 },
  buscando: { type: Boolean, default: false },
})

const dica = (v) => {
  if (v.ja) return 'Já está nas vozes adicionais desta obra'
  if (v.corrigidoDe) return `Escrito “${v.corrigidoDe}” na ficha`
  return v.id ? 'Dublador do TMDB' : 'Pessoa do app (sem TMDB)'
}
</script>

<template>
  <section class="d-grid gap-sx m-t-default" aria-labelledby="previa-vozes">
    <h3 id="previa-vozes" class="section-kicker m-0">Vozes adicionais · {{ escolhidas }} de {{ novas }}</h3>
    <Carregando v-if="buscando" texto="Procurando os dubladores…" />
    <div v-else class="d-flex flex-wrap gap-sx">
      <!-- a voz é do modal (a lista reativa dele): marcar aqui muda a escolha lá -->
      <button
        v-for="v in vozes"
        :key="v.nome"
        class="chip"
        :class="{ ativo: v.marcada && !v.ja }"
        type="button"
        :disabled="v.ja"
        :title="dica(v)"
        @click="v.marcada = !v.marcada"
      >{{ v.nome }}<span v-if="v.nota" class="txt-color-muted"> ({{ v.nota }})</span><template v-if="v.ja"> ✓</template></button>
    </div>
  </section>
</template>
