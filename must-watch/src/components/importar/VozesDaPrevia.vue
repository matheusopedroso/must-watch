<script setup>
/*
 * Vozes adicionais da prévia ("Outras vozes" da ficha, "Vozes adicionais" da wiki): o admin escolhe quais
 * entram (utils/vozesAdicionais.js). Quem já está na obra aparece com ✓ e não conta de novo.
 */
import Carregando from '@/components/Carregando.vue'

defineProps({
  vozes: { type: Array, default: () => [] },   // as visíveis: [{ id, nome, corrigidoDe, marcada, ja, confira }]
  fora: { type: Array, default: () => [] },    // os nomes que a prévia tirou: [{ nome, motivo }] (utils/classificarNome.js)
  escolhidas: { type: Number, default: 0 },
  novas: { type: Number, default: 0 },
  buscando: { type: Boolean, default: false },
})
const emit = defineEmits(['devolver'])

const dica = (v) => {
  if (v.ja) return 'Já está nas vozes adicionais desta obra'
  if (v.corrigidoDe) return `Escrito “${v.corrigidoDe}” na ficha`
  if (v.confira) return 'Uma palavra só, sem cadastro no TMDB: confira se é mesmo uma pessoa'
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
      >{{ v.nome }}<span v-if="v.nota" class="txt-color-muted"> ({{ v.nota }})</span><template v-if="v.ja"> ✓</template><span v-if="v.confira" class="txt-color-muted"> · confira</span></button>
    </div>
    <!-- o que a prévia tirou (papel, crédito técnico, título): fora por padrão; "É pessoa" devolve e o nome fica aprendido -->
    <ul v-if="fora.length && !buscando" class="d-grid gap-sx p-0 m-0 lista-fora" aria-label="Nomes que ficaram de fora">
      <li v-for="f in fora" :key="`fora-${f.nome}`" class="d-flex flex-wrap align-center gap-sx txt-size-sx txt-color-muted">
        <s>{{ f.nome }}</s> — {{ f.motivo }}
        <button class="btn-link" type="button" @click="emit('devolver', f)">É pessoa</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.lista-fora { list-style: none; }
</style>
