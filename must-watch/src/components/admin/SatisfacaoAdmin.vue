<script setup>
/*
 * Admin → Painel → Uso: a pergunta de satisfação (utils/satisfacao.js). O NPS, quantos deram cada
 * nota e os comentários (com o foco de quem respondeu). Lê satisfacao/ só ao tocar em "Ver".
 */
import { computed, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { NOTAS, categoria, resumoSatisfacao } from '@/utils/satisfacao'
import { focoPorId } from '@/utils/foco'

const ui = useUiStore()
const respostas = ref(null)
const carregando = ref(false)
const resumo = computed(() => (respostas.value ? resumoSatisfacao(respostas.value) : null))
const maior = computed(() => Math.max(1, ...(resumo.value?.porNota || [0])))
const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '')

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    const { listarSatisfacaoFirebase } = await import('@/services/firebase/satisfacao')
    respostas.value = await listarSatisfacaoFirebase()
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para ler as respostas.', { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Satisfação</h2>
    <p class="texto">"De 0 a 10, quanto você indicaria o Must Watch?" — perguntado na Início depois de uma semana de uso.</p>

    <div v-if="resumo?.total" class="d-grid gap-default">
      <div class="numeros d-flex flex-wrap gap-default">
        <div class="d-grid"><strong class="grande">{{ resumo.nps > 0 ? '+' : '' }}{{ resumo.nps }}</strong><span class="rotulo">NPS</span></div>
        <div class="d-grid"><strong class="grande">{{ resumo.media }}</strong><span class="rotulo">média</span></div>
        <div class="d-grid"><strong class="grande">{{ resumo.total }}</strong><span class="rotulo">{{ resumo.total === 1 ? 'resposta' : 'respostas' }}</span></div>
      </div>
      <div class="barras d-grid" aria-label="Quantos deram cada nota">
        <div v-for="n in NOTAS" :key="n" class="coluna d-grid" :title="`${n}: ${resumo.porNota[n]}`">
          <span class="barra radius-sx" :class="categoria(n)" :style="{ height: `${(resumo.porNota[n] / maior) * 64}px` }" />
          <span class="rotulo txt-align-center">{{ n }}</span>
        </div>
      </div>
      <p class="dica">{{ resumo.promotores }} promotores (9–10) · {{ resumo.neutros }} neutros (7–8) · {{ resumo.detratores }} detratores (0–6)</p>
      <ul v-if="resumo.comentarios.length" class="comentarios d-grid gap-sx">
        <li v-for="(c, i) in resumo.comentarios" :key="i" class="comentario d-grid gap-sx p-default radius-default">
          <span class="rotulo"><strong :class="categoria(c.nota)">{{ c.nota }}</strong> · {{ data(c.em) }}<template v-if="c.foco"> · {{ focoPorId(c.foco).curto }}</template></span>
          <span>{{ c.comentario }}</span>
        </li>
      </ul>
    </div>
    <p v-else-if="resumo" class="dica">Ninguém respondeu ainda.</p>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="carregando" @click="ver">
        {{ carregando ? 'Carregando…' : resumo ? 'Atualizar' : 'Ver respostas' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.grande { font-family: var(--display); font-size: 32px; line-height: 1; }
.rotulo { color: var(--muted); font-size: 11px; }
.barras { grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 4px; align-items: end; }
.coluna { gap: 4px; align-items: end; }
.barra { display: block; min-height: 2px; }
.barra.promotor, strong.promotor { background: var(--teal); color: var(--teal); }
.barra.neutro, strong.neutro { background: rgba(244, 237, 224, 0.35); color: var(--cream); }
.barra.detrator, strong.detrator { background: #d98a78; color: #d98a78; }
strong.promotor, strong.neutro, strong.detrator { background: none; }
.comentarios { margin: 0; padding: 0; list-style: none; }
.comentario { background: rgba(244, 237, 224, 0.04); font-size: 13px; line-height: 1.5; }
</style>
