<script setup>
/* Os destaques do período: o título com a sua maior nota, o gênero, o mês e o dia da semana */
import { computed } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { contar } from '@/utils/retrospectiva'

const props = defineProps({
  resumo: { type: Object, required: true },
  ehAno: { type: Boolean, default: false }, // "mês mais ativo" só faz sentido no ano
})
const ui = useUiStore()

const cartoes = computed(() => {
  const r = props.resumo
  return [
    r.genero && { id: 'genero', sobre: 'Gênero que mais apareceu', valor: r.genero },
    props.ehAno && r.mes && { id: 'mes', sobre: 'Mês mais animado', valor: r.mes.nome, detalhe: contar(r.mes.total, 'sessão', 'sessões') },
    r.diaDaSemana && { id: 'dia', sobre: 'Seu dia de assistir', valor: r.diaDaSemana.nome, detalhe: contar(r.diaDaSemana.total, 'sessão', 'sessões') },
  ].filter(Boolean)
})
const estrelas = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))
</script>

<template>
  <section class="destaques d-grid gap-sx" aria-label="Destaques do período">
    <button v-if="resumo.favorito" class="favorito radius-default d-flex align-center gap-default p-default" type="button" @click="ui.abrirDetalhes(resumo.favorito)">
      <img v-if="resumo.favorito.poster" class="radius-sx" :src="imagem(resumo.favorito.poster, 's')" alt="" />
      <span class="d-grid gap-sx">
        <span class="sobre">Sua nota mais alta</span>
        <strong class="valor">{{ resumo.favorito.titulo }}</strong>
        <span class="estrelas" :aria-label="`${resumo.favorito.notaUsuario} de 5 estrelas`">{{ estrelas(resumo.favorito.notaUsuario) }}</span>
      </span>
    </button>
    <div v-for="c in cartoes" :key="c.id" class="destaque-cartao radius-default d-grid gap-sx p-default">
      <span class="sobre">{{ c.sobre }}</span>
      <strong class="valor">{{ c.valor }}</strong>
      <span v-if="c.detalhe" class="detalhe">{{ c.detalhe }}</span>
    </div>
  </section>
</template>

<style scoped>
.destaques { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 720px) { .destaques { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1000px) { .destaques { grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)); } }
.favorito,
.destaque-cartao {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  text-align: left;
  align-content: start;
}
.favorito { cursor: pointer; }
.favorito:hover { border-color: rgba(var(--gold-rgb), 0.4); }
.favorito img { flex: 0 0 64px; width: 64px; aspect-ratio: 2 / 3; object-fit: cover; }
.sobre { color: var(--muted); font-size: 0.75rem; }
.valor { font-family: var(--display); font-size: 1.25rem; line-height: 1.2; text-transform: capitalize; overflow-wrap: anywhere; }
.favorito > span { min-width: 0; }
.favorito .valor { text-transform: none; }
.estrelas { color: var(--gold); letter-spacing: 0.1em; }
.detalhe { color: var(--muted); font-size: 0.75rem; }
</style>
