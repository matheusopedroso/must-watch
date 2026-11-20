<script setup>
/*
 * Um gráfico da Análise (Chart.js, só as peças usadas, por import() ao montar: só quem abre a
 * Análise baixa). As cores vêm do tema do app (--teal, --gold, --muted…), lidas na hora.
 *
 *   tipo        'barras' (padrão) ou 'rosca'
 *   rotulos     os nomes do eixo (ou das fatias)
 *   series      [{ rotulo, valores, cor?: 'teal'|'gold'|'erro'|'muted', empilhar? }]
 *   deitado     barras na horizontal (listas com nomes longos)
 *   referencia  { valor, rotulo }: uma linha tracejada (a cota grátis)
 *   descricao   o texto para leitor de tela (o gráfico é uma imagem)
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { numero } from '@/utils/numeros'

// o Chart.js com só as peças usadas, carregado uma vez (o primeiro gráfico que monta)
let chartJs = null
const carregarChart = () => (chartJs ||= import('chart.js').then((m) => {
  m.Chart.register(m.ArcElement, m.BarController, m.BarElement, m.CategoryScale, m.DoughnutController, m.Legend,
    m.LineController, m.LineElement, m.LinearScale, m.PointElement, m.Tooltip)
  return m.Chart
}))

const props = defineProps({
  tipo: { type: String, default: 'barras' },
  rotulos: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  deitado: { type: Boolean, default: false },
  referencia: { type: Object, default: null },
  descricao: { type: String, required: true },
  baixo: { type: Boolean, default: false },
})

// as cores do tema, lidas do CSS (o mesmo valor que as telas usam)
const css = (nome, reserva) => (typeof document === 'undefined' ? reserva
  : getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || reserva)
const tema = () => {
  const creme = css('--cream-rgb', '245, 240, 225')
  return {
    teal: css('--teal', '#6fb3a9'), gold: css('--gold', '#e3b341'), erro: css('--erro', '#e06c6c'), muted: css('--muted', '#999'),
    grade: `rgba(${creme}, 0.08)`, texto: `rgba(${creme}, 0.72)`, fonte: css('--ui', 'system-ui'),
  }
}
// a rosca: uma cor por fatia, do tema e depois em tons do creme
const fatias = (t, n) => [t.teal, t.gold, t.erro, t.muted, ...Array.from({ length: Math.max(0, n - 4) }, (_, i) => `rgba(${css('--cream-rgb', '245, 240, 225')}, ${0.5 - i * 0.06})`)].slice(0, n)

const dados = computed(() => {
  const t = tema()
  if (props.tipo === 'rosca') {
    const valores = props.series[0]?.valores || []
    return { labels: props.rotulos, datasets: [{ data: valores, backgroundColor: fatias(t, valores.length), borderWidth: 0 }] }
  }
  const barras = props.series.map((s) => ({
    type: 'bar', label: s.rotulo, data: s.valores, backgroundColor: t[s.cor || 'teal'] || s.cor,
    borderRadius: 4, maxBarThickness: 32, stack: s.empilhar ? 'pilha' : undefined, order: 2,
  }))
  const linha = props.referencia ? [{
    type: 'line', label: props.referencia.rotulo, data: props.rotulos.map(() => props.referencia.valor),
    borderColor: t.gold, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, pointHitRadius: 0, order: 1,
  }] : []
  return { labels: props.rotulos, datasets: [...barras, ...linha] }
})

const opcoes = computed(() => {
  const t = tema()
  const fonte = { family: t.fonte, size: 11 }
  const dica = {
    callbacks: {
      label: (c) => `${c.dataset.label || c.label}: ${numero(c.parsed?.[props.deitado ? 'x' : 'y'] ?? c.parsed ?? 0)}`,
    },
  }
  if (props.tipo === 'rosca') {
    return {
      responsive: true, maintainAspectRatio: false, cutout: '64%',
      plugins: {
        legend: { position: 'right', labels: { color: t.texto, font: fonte, boxWidth: 8, boxHeight: 8, usePointStyle: true } },
        tooltip: { callbacks: { label: (c) => `${c.label}: ${numero(c.parsed)}` } },
      },
    }
  }
  const eixoValor = { beginAtZero: true, stacked: props.series.some((s) => s.empilhar), grid: { color: t.grade }, border: { display: false }, ticks: { color: t.texto, font: fonte, maxRotation: 0, maxTicksLimit: 6, callback: (v) => numero(v) } }
  const eixoNome = { stacked: props.series.some((s) => s.empilhar), grid: { display: false }, border: { display: false }, ticks: { color: t.texto, font: fonte, autoSkip: true, maxRotation: 0 } }
  return {
    responsive: true, maintainAspectRatio: false, indexAxis: props.deitado ? 'y' : 'x',
    interaction: { mode: 'index', intersect: false },
    scales: props.deitado ? { x: eixoValor, y: eixoNome } : { x: eixoNome, y: eixoValor },
    plugins: {
      legend: { display: props.series.length > 1 || Boolean(props.referencia), labels: { color: t.texto, font: fonte, boxWidth: 8, boxHeight: 8, usePointStyle: true } },
      tooltip: dica,
    },
  }
})

// desenha ao montar; nos dados novos (o "Atualizar"), troca os dados e as opções sem recriar
const tela = ref(null)
let grafico = null
onMounted(async () => {
  const Chart = await carregarChart()
  if (!tela.value) return // saiu da tela antes do Chart.js chegar
  grafico = new Chart(tela.value, { type: props.tipo === 'rosca' ? 'doughnut' : 'bar', data: dados.value, options: opcoes.value })
})
watch([dados, opcoes], ([d, o]) => {
  if (!grafico) return
  grafico.data = d
  grafico.options = o
  grafico.update()
})
onBeforeUnmount(() => { grafico?.destroy(); grafico = null })
</script>

<template>
  <div class="consumo-grafico" :class="{ baixo }" role="img" :aria-label="descricao">
    <canvas ref="tela" />
  </div>
</template>
