<script setup>
/*
 * Campo de data com o calendário do app (no lugar do <input type="date">, que no tema escuro
 * mostrava o ícone do sistema apagado e um calendário diferente em cada navegador).
 *
 *   <CampoData v-model="ate" :min="hoje" :max="limite" rotulo="Prazo" limpavel />
 *   <CampoData v-model="publicarEm" com-hora />          valor "AAAA-MM-DDTHH:mm" (o do datetime-local)
 *   compacto     a altura menor dos formulários de admin (.campo.compacto)
 *   placeholder  o texto sem data ("Escolher data")
 *   classe-campo classes a mais no campo (ex.: "p-sx radius-sx", o campo quadrado de um formulário)
 *   comecar-pelos-anos  sem data, abre na lista de anos (data de nascimento)
 *
 * O valor é o mesmo do input nativo: "AAAA-MM-DD" (ou '' sem data). No computador o calendário
 * abre embaixo do campo (ou em cima, se não couber); no celular, como uma folha na parte de baixo.
 * Teclado: setas andam pelos dias, PageUp/PageDown pelos meses, Enter escolhe, Esc fecha.
 * O título do mês troca para os anos e depois os meses (data de nascimento: anos para trás).
 * As contas: utils/calendario.js. O visual: assets/components/_calendario.scss.
 */
import '@/assets/components/_calendario.scss'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { chaveDoDia } from '@/utils/datas'
import {
  anoPermitido, anosDaPagina, DIAS_SEMANA, ehIso, juntarDataHora, limitar, MESES_CURTOS, mesPermitido, nomeDoDia, partesDe, permitido,
  semanasDoMes, separarDataHora, somarDiasIso, somarMeses, somarMesesIso, textoDoCampo, tituloDoMes,
} from '@/utils/calendario'

const modelo = defineModel({ type: String, default: '' })
const props = defineProps({
  min: { type: String, default: '' },
  max: { type: String, default: '' },
  rotulo: { type: String, default: 'Data' },
  placeholder: { type: String, default: 'Escolher data' },
  limpavel: { type: Boolean, default: false },
  compacto: { type: Boolean, default: false },
  comHora: { type: Boolean, default: false },
  passoMinutos: { type: Number, default: 5 },
  classeCampo: { type: String, default: '' },
  comecarPelosAnos: { type: Boolean, default: false },
})

const limites = computed(() => ({ min: (props.min || '').slice(0, 10), max: (props.max || '').slice(0, 10) }))
const valor = computed(() => (props.comHora ? separarDataHora(modelo.value) : { data: ehIso(modelo.value) ? modelo.value : '', hora: '' }))
const texto = computed(() => {
  if (!valor.value.data) return ''
  return props.comHora && valor.value.hora ? `${textoDoCampo(valor.value.data)}, ${valor.value.hora}` : textoDoCampo(valor.value.data)
})

/* ── abrir, posicionar e fechar ── */
const aberto = ref(false)
const campo = ref(null)
const pop = ref(null)
const posicao = ref({})
const celular = ref(false)
const vista = ref('dias') // 'dias' | 'anos' | 'meses'
const mes = ref({ ano: 2026, mes: 0 })
const foco = ref('') // o dia com o foco do teclado
const hoje = ref(chaveDoDia())
const horaRascunho = ref('20:00')

function posicionar() {
  if (!aberto.value || !campo.value) return
  celular.value = window.matchMedia('(max-width: 560px)').matches
  if (celular.value) { posicao.value = {}; return }
  const r = campo.value.getBoundingClientRect()
  const altura = pop.value?.offsetHeight || 400
  const largura = pop.value?.offsetWidth || 320
  const cabeEmbaixo = r.bottom + 8 + altura <= window.innerHeight - 8
  const topo = cabeEmbaixo ? r.bottom + 8 : Math.max(8, r.top - 8 - altura)
  const esquerda = Math.min(Math.max(8, r.left), window.innerWidth - largura - 8)
  posicao.value = { top: `${topo}px`, left: `${esquerda}px` }
}

async function abrir() {
  hoje.value = chaveDoDia()
  const base = valor.value.data || limitar(hoje.value, limites.value)
  const p = partesDe(base)
  mes.value = { ano: p.ano, mes: p.mes }
  foco.value = base
  vista.value = props.comecarPelosAnos && !valor.value.data ? 'anos' : 'dias'
  horaRascunho.value = valor.value.hora || '20:00'
  aberto.value = true
  await nextTick()
  posicionar()
  focarDia()
}

function fechar(devolverFoco = true) {
  if (!aberto.value) return
  aberto.value = false
  if (devolverFoco) campo.value?.focus({ preventScroll: true })
}

function focarDia() {
  nextTick(() => pop.value?.querySelector(`[data-dia="${foco.value}"]`)?.focus({ preventScroll: true }))
}

function foraDoCalendario(e) {
  if (!aberto.value) return
  if (pop.value?.contains(e.target) || campo.value?.contains(e.target)) return
  fechar(false)
}
watch(aberto, (a) => {
  const metodo = a ? 'addEventListener' : 'removeEventListener'
  document[metodo]('pointerdown', foraDoCalendario, true)
  window[metodo]('resize', posicionar)
  window[metodo]('scroll', posicionar, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', foraDoCalendario, true)
  window.removeEventListener('resize', posicionar)
  window.removeEventListener('scroll', posicionar, true)
})

/* ── escolher ── */
function escolher(iso) {
  if (!permitido(iso, limites.value)) return
  if (props.comHora) {
    foco.value = iso
    modelo.value = juntarDataHora(iso, horaRascunho.value)
    return // com hora, fecha no "Pronto"
  }
  modelo.value = iso
  fechar()
}
function irParaHoje() {
  const iso = limitar(hoje.value, limites.value)
  const p = partesDe(iso)
  mes.value = { ano: p.ano, mes: p.mes }
  vista.value = 'dias'
  escolher(iso)
}
function limpar() {
  modelo.value = ''
  fechar()
}
function mudarHora(h) {
  horaRascunho.value = h
  if (valor.value.data) modelo.value = juntarDataHora(valor.value.data, h)
}

/* ── a grade ── */
const semanas = computed(() => semanasDoMes(mes.value, { hoje: hoje.value, escolhido: valor.value.data, ...limites.value }))
const anos = computed(() => anosDaPagina(mes.value.ano))
const podeVoltar = computed(() => {
  if (vista.value === 'dias') { const m = somarMeses(mes.value, -1); return mesPermitido(m.ano, m.mes, limites.value) }
  if (vista.value === 'anos') return anoPermitido(anos.value[0] - 1, limites.value)
  return anoPermitido(mes.value.ano - 1, limites.value)
})
const podeAvancar = computed(() => {
  if (vista.value === 'dias') { const m = somarMeses(mes.value, 1); return mesPermitido(m.ano, m.mes, limites.value) }
  if (vista.value === 'anos') return anoPermitido(anos.value[11] + 1, limites.value)
  return anoPermitido(mes.value.ano + 1, limites.value)
})
function andar(n) {
  if (vista.value === 'dias') mes.value = somarMeses(mes.value, n)
  else if (vista.value === 'anos') mes.value = { ...mes.value, ano: mes.value.ano + 12 * n }
  else mes.value = { ...mes.value, ano: mes.value.ano + n }
}
const tituloDaVista = computed(() => {
  if (vista.value === 'anos') return `${anos.value[0]} – ${anos.value[11]}`
  if (vista.value === 'meses') return String(mes.value.ano)
  return tituloDoMes(mes.value)
})
function trocarVista() {
  vista.value = vista.value === 'dias' ? 'anos' : vista.value === 'anos' ? 'meses' : 'dias'
}
function escolherAno(a) {
  mes.value = { ...mes.value, ano: a }
  vista.value = 'meses'
}
function escolherMes(m) {
  mes.value = { ...mes.value, mes: m }
  vista.value = 'dias'
  const dia = Math.min(partesDe(foco.value)?.dia || 1, 28)
  foco.value = limitar(`${mes.value.ano}-${String(m + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`, limites.value)
  focarDia()
}

/* teclado na grade: setas, PageUp/PageDown, Home/End, Enter */
function teclado(e) {
  if (e.key === 'Escape') { e.stopPropagation(); fechar(); return }
  if (e.key === 'Tab') { prenderTab(e); return }
  if (vista.value !== 'dias' || !e.target.dataset?.dia) return
  const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  let novo = null
  if (passos[e.key]) novo = somarDiasIso(foco.value, passos[e.key])
  else if (e.key === 'PageUp') novo = somarMesesIso(foco.value, -1)
  else if (e.key === 'PageDown') novo = somarMesesIso(foco.value, 1)
  if (!novo) return
  e.preventDefault()
  foco.value = limitar(novo, limites.value)
  const p = partesDe(foco.value)
  mes.value = { ano: p.ano, mes: p.mes }
  focarDia()
}
function prenderTab(e) {
  e.stopPropagation() // o modal por trás não leva o foco embora
  const itens = [...pop.value.querySelectorAll('button:not([disabled]), select')].filter((x) => x.tabIndex !== -1)
  if (!itens.length) return
  const i = itens.indexOf(document.activeElement)
  const proximo = e.shiftKey ? (i <= 0 ? itens.length - 1 : i - 1) : (i === itens.length - 1 ? 0 : i + 1)
  e.preventDefault()
  itens[proximo].focus()
}

/* as horas e os minutos (com hora) */
const HORAS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
const minutos = computed(() => Array.from({ length: Math.ceil(60 / props.passoMinutos) }, (_, i) => String(i * props.passoMinutos).padStart(2, '0')))
const horaEscolhida = computed(() => horaRascunho.value.slice(0, 2))
const minutoEscolhido = computed(() => {
  const m = horaRascunho.value.slice(3, 5)
  return minutos.value.includes(m) ? m : minutos.value[0]
})
</script>

<template>
  <div class="campo-data-caixa" :class="{ compacto }">
    <button
      ref="campo"
      type="button"
      class="campo campo-data d-flex align-center gap-sx"
      :class="[classeCampo, { compacto, vazio: !texto, aberto }]"
      :aria-label="`${rotulo}: ${texto || 'sem data'}`"
      aria-haspopup="dialog"
      :aria-expanded="aberto"
      @click="aberto ? fechar() : abrir()"
    >
      <IconeApp nome="calendario" class="campo-data-icone" />
      <span class="campo-data-texto">{{ texto || placeholder }}</span>
    </button>
    <button v-if="limpavel && modelo" type="button" class="campo-data-limpar flex-center radius-full" :aria-label="`Tirar a data de ${rotulo}`" @click="limpar">
      <IconeApp nome="fechar" />
    </button>

    <Teleport to="body">
      <div v-if="aberto && celular" class="calendario-fundo" aria-hidden="true" @click="fechar()"></div>
      <div
        v-if="aberto"
        ref="pop"
        class="calendario-pop d-grid gap-sx"
        :class="{ celular }"
        :style="posicao"
        role="dialog"
        :aria-label="rotulo"
        @keydown="teclado"
      >
        <header class="calendario-topo d-flex align-center gap-sx">
          <button type="button" class="calendario-titulo" :aria-label="`${tituloDaVista}: trocar a visão`" @click="trocarVista">
            {{ tituloDaVista }} <IconeApp nome="seta-baixo" class="calendario-seta" :class="{ girada: vista !== 'dias' }" />
          </button>
          <button type="button" class="botao-icone m-l-auto" :disabled="!podeVoltar" aria-label="Anterior" @click="andar(-1)"><IconeApp nome="seta-esquerda" /></button>
          <button type="button" class="botao-icone" :disabled="!podeAvancar" aria-label="Próximo" @click="andar(1)"><IconeApp nome="seta-direita" /></button>
        </header>

        <div v-if="vista === 'dias'" class="calendario-grade" role="grid" :aria-label="tituloDaVista">
          <div class="calendario-semana" role="row">
            <span v-for="(d, i) in DIAS_SEMANA" :key="i" class="calendario-dia-semana" role="columnheader" :aria-label="d.nome">{{ d.curto }}</span>
          </div>
          <div v-for="(semana, s) in semanas" :key="s" class="calendario-semana" role="row">
            <button
              v-for="c in semana"
              :key="c.iso"
              type="button"
              role="gridcell"
              class="calendario-dia"
              :class="{ fora: !c.doMes, hoje: c.hoje, escolhido: c.escolhido }"
              :data-dia="c.iso"
              :disabled="c.desativado"
              :tabindex="c.iso === foco ? 0 : -1"
              :aria-selected="c.escolhido"
              :aria-current="c.hoje ? 'date' : undefined"
              :aria-label="nomeDoDia(c.iso)"
              @click="escolher(c.iso)"
            >{{ c.dia }}</button>
          </div>
        </div>

        <div v-else-if="vista === 'anos'" class="calendario-lista">
          <button v-for="a in anos" :key="a" type="button" class="calendario-item" :class="{ escolhido: a === mes.ano }" :disabled="!anoPermitido(a, limites)" @click="escolherAno(a)">{{ a }}</button>
        </div>

        <div v-else class="calendario-lista">
          <button v-for="(nome, m) in MESES_CURTOS" :key="m" type="button" class="calendario-item" :class="{ escolhido: m === mes.mes }" :disabled="!mesPermitido(mes.ano, m, limites)" @click="escolherMes(m)">{{ nome }}</button>
        </div>

        <div v-if="comHora" class="calendario-hora d-flex align-center gap-sx">
          <IconeApp nome="relogio" class="campo-data-icone" />
          <select class="campo compacto" aria-label="Hora" :value="horaEscolhida" @change="mudarHora(`${$event.target.value}:${minutoEscolhido}`)">
            <option v-for="h in HORAS" :key="h" :value="h">{{ h }}h</option>
          </select>
          <select class="campo compacto" aria-label="Minutos" :value="minutoEscolhido" @change="mudarHora(`${horaEscolhida}:${$event.target.value}`)">
            <option v-for="m in minutos" :key="m" :value="m">{{ m }}</option>
          </select>
        </div>

        <footer class="calendario-rodape d-flex align-center gap-sx">
          <button type="button" class="pilula" :disabled="!permitido(limitar(hoje, limites), limites)" @click="irParaHoje">Hoje</button>
          <button v-if="limpavel && modelo" type="button" class="pilula" @click="limpar">Limpar</button>
          <button v-if="comHora || celular" type="button" class="pilula destaque m-l-auto" @click="fechar()">Pronto</button>
        </footer>
      </div>
    </Teleport>
  </div>
</template>
