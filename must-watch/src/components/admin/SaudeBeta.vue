<script setup>
/*
 * Admin → Visão geral → "Saúde do beta": os números que dizem se o app está vivo — ativos na
 * semana, quantas pessoas abrem por dia (gráfico de 14 dias), quem entrou, quem voltou e a
 * satisfação, e o aviso de documento perto do limite (leva à Base de dados). Vem do resumo que o servidor fecha todo dia às 6h (functions/resumoAdmin.js):
 * 1 leitura ao abrir; "Atualizar" recalcula na hora. Regras de exibição: utils/saudeBeta.js.
 */
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { lerResumoAdmin, recalcularResumoAdmin } from '@/repositorios/resumoAdmin'
import { useUiStore } from '@/stores/ui'
import { barrasDoGrafico, diaCurto, textoNps, variacao } from '@/utils/saudeBeta'

const ui = useUiStore()
const resumo = ref(null)
const carregando = ref(true)
const recalculando = ref(false)

onMounted(async () => {
  try {
    resumo.value = await lerResumoAdmin()
  } catch {
    resumo.value = null
  } finally {
    carregando.value = false
  }
})

async function recalcular() {
  if (recalculando.value) return
  recalculando.value = true
  try {
    resumo.value = await recalcularResumoAdmin()
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para calcular agora.', { icone: 'aviso' })
  } finally {
    recalculando.value = false
  }
}

const quando = computed(() => (resumo.value?.atualizadoEm
  ? new Date(resumo.value.atualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  : ''))
const ativos = computed(() => variacao(resumo.value?.ativos?.semana, resumo.value?.ativos?.anterior))
const novos = computed(() => variacao(resumo.value?.novos?.semana, resumo.value?.novos?.anterior))
const barras = computed(() => barrasDoGrafico(resumo.value?.porDia || []))
const media = computed(() => String(resumo.value?.mediaPorDia ?? 0).replace('.', ','))
const documentos = computed(() => (resumo.value?.documentos || []).map((d) => `${d.nome} (${d.pct}%)`).join(', '))
</script>

<template>
  <section class="d-grid gap-sx" aria-labelledby="saude-beta">
    <div class="barra-filtros">
      <h2 id="saude-beta" class="grupo-titulo">Saúde do beta</h2>
      <span v-if="quando" class="atualizado">atualizado {{ quando }}</span>
      <button class="link-atualizar m-l-auto" type="button" :disabled="recalculando" @click="recalcular">
        {{ recalculando ? 'Calculando…' : 'Atualizar' }}
      </button>
    </div>

    <p v-if="carregando" class="vazio-lista">Carregando…</p>
    <p v-else-if="!resumo" class="vazio-lista">O primeiro resumo sai amanhã às 6h. Toque em "Atualizar" para calcular agora.</p>
    <RouterLink v-if="documentos" :to="{ name: 'base-dados' }" class="cartao alerta-doc d-grid gap-sx">
      <strong>Documento perto do limite</strong>
      <span class="tom">Acima de 50% de 1 MB: {{ documentos }}. Vale planejar a divisão.</span>
    </RouterLink>
    <div v-if="resumo" class="grade-saude d-grid gap-sx">
      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Ativos na semana</span>
        <strong class="numero">{{ resumo.ativos.semana }}<small> de {{ resumo.testadores }}</small></strong>
        <span class="tom" :class="ativos.tom">{{ ativos.texto }}</span>
      </div>

      <div class="cartao d-grid gap-sx grafico-cartao">
        <span class="rotulo">Abrem por dia</span>
        <strong class="numero">{{ media }}<small> na média da semana</small></strong>
        <div class="grafico d-flex" role="img" :aria-label="`Pessoas por dia nos últimos 14 dias: ${barras.map((b) => b.pessoas).join(', ')}`">
          <span
            v-for="b in barras"
            :key="b.dia"
            class="barra-dia"
            :class="{ semana: barras.indexOf(b) >= 7 }"
            :style="{ height: `${b.altura}%` }"
            :title="`${diaCurto(b.dia)}: ${b.pessoas}`"
          ></span>
        </div>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Entraram na semana</span>
        <strong class="numero">{{ resumo.novos.semana }}</strong>
        <span class="tom" :class="novos.tom">{{ novos.texto }}</span>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Voltaram</span>
        <strong class="numero">{{ resumo.retencao ? `${resumo.retencao.pct}%` : '–' }}</strong>
        <span class="tom igual">{{ resumo.retencao ? `de ${resumo.retencao.base} que entraram há 1 a 4 semanas` : 'ninguém entrou há 1 a 4 semanas' }}</span>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Satisfação (NPS)</span>
        <strong class="numero">{{ textoNps(resumo.satisfacao?.nps) }}</strong>
        <span class="tom igual">{{ resumo.satisfacao?.respostas ? `${resumo.satisfacao.respostas} ${resumo.satisfacao.respostas === 1 ? 'resposta' : 'respostas'}` : 'sem respostas ainda' }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.grade-saude { grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); }
.grafico-cartao { grid-column: span 2; }
@media (max-width: 560px) { .grafico-cartao { grid-column: 1 / -1; } }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; }
.numero { font-family: var(--display); font-size: 2rem; line-height: 1; }
.numero small { margin-left: 4px; color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 400; }
.tom { font-size: 11.5px; }
.tom.sobe { color: var(--teal); }
.tom.desce { color: var(--erro); }
.tom.igual { color: var(--muted); }
.alerta-doc { border-color: rgba(var(--erro-rgb), 0.5); color: var(--cream); text-decoration: none; }
.alerta-doc strong { color: var(--erro); font-family: var(--ui); font-size: 14px; }
.alerta-doc:hover, .alerta-doc:focus-visible { background: rgba(var(--erro-rgb), 0.08); outline: none; }
.atualizado { color: var(--muted); font-size: 11.5px; }
.link-atualizar { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
/* 14 dias: a semana passada apagada, esta em destaque. Um gráfico miúdo, daí o vão de 4px */
.grafico { align-items: flex-end; gap: 4px; height: 48px; }
.barra-dia { flex: 1; min-height: 2px; border-radius: 2px; background: rgba(var(--cream-rgb), 0.14); }
.barra-dia.semana { background: var(--teal); }
</style>
