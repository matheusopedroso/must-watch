<script setup>
/*
 * Admin → Importação em lote → "Lote do DubLanet": a fila do lote automático importada À MÃO, obra por obra
 * (desenho: docs/superpowers/specs/2026-12-16-lote-dublanet-manual-design.md). Cada obra é uma chamada à função
 * do servidor (functions/loteManual.js → importarDoLoteDublanet), que roda o MESMO motor da rodada automática,
 * com as mesmas travas de custo; uma chamada por vez (a próxima só depois da anterior voltar).
 * O que sai aqui sai da fila; o automático segue de onde parou. O limite do dia é o mesmo (LIMITE_DO_LOTE: 40 mil gravações do lote).
 * A lista das últimas fica neste navegador.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { contarLoteDublanet, importarDoLoteDublanet } from '@/repositorios/loteManual'
import { numero, plural } from '@/utils/numeros'

const TIPOS = [
  { valor: 'tudo', rotulo: 'Tudo (a ordem da fila)' },
  { valor: 'versoes', rotulo: 'Só as obras com versões' },
  { valor: 'serie', rotulo: 'Só séries' },
  { valor: 'filme', rotulo: 'Só filmes' },
]
const QUANTAS = [10, 25, 50].map((n) => ({ valor: n, rotulo: `${n} obras` }))
const ROTULOS = {
  completado: 'importada',
  'sem-dublanet': 'sem o DubLanet',
  completa: 'já completa',
  'sem-elenco': 'sem elenco',
  'ja-conferida': 'já conferida',
  'ja-tinha-vozes': 'já tinha vozes',
  'grande-demais': 'grande demais',
  'ficha-lenta': 'ficha lenta',
  erro: 'erro',
}
const MOTIVOS = {
  'sem-dublanet': 'o DubLanet não tem esta obra (ou nenhuma linha casou com segurança)',
  completa: 'o elenco principal já tem voz',
  'grande-demais': 'nunca caberia num dia do lote: fica para importar pelo título',
  'ficha-lenta': 'a ficha não respondeu 3 vezes: saiu da fila',
  'sem-elenco': 'a obra não tem elenco no TMDB',
}

const escolha = useLocalStorage('mustwatch:lote-dublanet-manual', { tipo: 'tudo', quantas: 10 }, { mergeDefaults: true })
const registro = useLocalStorage('mustwatch:lote-dublanet-manual-registro', [])
const numeros = ref(null) // { fila: { total, filmes, series, versoes }, hoje: { gravacoes, limite, sobra } }
const rodando = ref(false)
const pausando = ref(false)
const parou = ref('')
const erro = ref('')
const feitasAgora = ref(0)
let parar = false

const sobraHoje = computed(() => numeros.value?.hoje?.sobra ?? Math.max(0, (numeros.value?.hoje?.limite || 0) - (numeros.value?.hoje?.gravacoes || 0)))
const naoHa = computed(() => {
  const f = numeros.value?.fila
  if (!f) return false
  return { tudo: f.total, versoes: f.versoes, serie: f.series, filme: f.filmes }[escolha.value.tipo] === 0
})

async function contar() {
  try {
    numeros.value = await contarLoteDublanet()
  } catch (e) {
    erro.value = e?.message || 'Não deu para ler a fila.'
  }
}
onMounted(contar)

async function importar() {
  if (rodando.value) return
  rodando.value = true
  parar = false
  parou.value = ''
  erro.value = ''
  feitasAgora.value = 0
  try {
    while (!parar && feitasAgora.value < escolha.value.quantas) {
      const r = await importarDoLoteDublanet(escolha.value.tipo)
      numeros.value = { fila: r.fila, hoje: r.hoje }
      if (r.feita) {
        registro.value = [{ ...r.feita, em: Date.now() }, ...registro.value].slice(0, 100)
        feitasAgora.value++
      }
      if (r.parou) { parou.value = r.parou; break }
    }
  } catch (e) {
    erro.value = e?.message || 'A importação falhou.'
  } finally {
    rodando.value = false
    pausando.value = false
  }
}
function pausar() {
  parar = true
  pausando.value = true
}
onBeforeUnmount(() => { parar = true })

const resumoDasVersoes = (r) => (r.versoes || []).filter((v) => v.status === 'completado').length
</script>

<template>
  <section class="cartao">
    <h2>Lote do DubLanet</h2>
    <p class="texto">
      A fila do lote automático, importada à mão: cada obra passa pelo mesmo motor (as versões, as travas de custo) e sai
      da fila. O automático, de hora em hora, segue de onde você parar. O limite do dia é o mesmo do automático.
    </p>

    <Carregando v-if="!numeros && !erro" texto="Lendo a fila…" />
    <div v-else-if="numeros" class="numeros m-b-default">
      <div><strong>{{ numero(numeros.fila.total) }}</strong><span>na fila</span></div>
      <div><strong>{{ numero(numeros.fila.versoes) }}</strong><span>com versões</span></div>
      <div><strong>{{ numero(numeros.fila.series) }}</strong><span>séries</span></div>
      <div><strong>{{ numero(numeros.fila.filmes) }}</strong><span>filmes</span></div>
      <div :class="{ erro: sobraHoje < 200 }"><strong>{{ numero(sobraHoje) }}</strong><span>gravações que sobram hoje</span></div>
    </div>

    <div class="escolhas d-grid gap-default m-b-default">
      <CampoSelect v-model="escolha.tipo" compacto rotulo="O que importar" :opcoes="TIPOS" :desativado="rodando" />
      <CampoSelect v-model="escolha.quantas" compacto rotulo="Quantas por vez" :opcoes="QUANTAS" :desativado="rodando" />
    </div>
    <div class="acoes">
      <button v-if="!rodando" class="btn-principal" type="button" :disabled="!numeros || naoHa || sobraHoje < 60" @click="importar">Importar</button>
      <button v-else class="btn-principal" type="button" :disabled="pausando" @click="pausar">{{ pausando ? 'Pausando depois desta obra…' : 'Pausar' }}</button>
    </div>
    <p v-if="rodando" class="atual">
      <span class="giro" aria-hidden="true"></span>
      Importando a {{ feitasAgora + 1 }}ª de {{ escolha.quantas }}… (uma obra leva de alguns segundos a uns minutos)
    </p>
    <p v-if="rodando" class="dica">Deixe esta aba aberta. Enquanto isso, a rodada automática espera.</p>
    <CaixaAviso v-if="naoHa && !rodando" tipo="info" titulo="Nada deste tipo na fila" class="m-t-default">Escolha outro tipo.</CaixaAviso>
    <CaixaAviso v-if="parou" tipo="atencao" titulo="Parou" class="m-t-default">{{ parou }}.</CaixaAviso>
    <CaixaAviso v-if="erro" tipo="erro" titulo="Não deu para continuar" class="m-t-default">{{ erro }}</CaixaAviso>
  </section>

  <section v-if="registro.length" class="cartao">
    <h2>Últimas obras</h2>
    <ul class="registro">
      <li v-for="r in registro" :key="r.chave + r.em" :class="r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink :to="{ name: 'elenco', params: { tipo: r.tipo || r.chave.split(':')[0], id: r.id || r.chave.split(':')[1] } }"><NomeDaObra :chave="r.chave" :titulo="r.titulo" /></RouterLink>
          <small v-if="r.status === 'completado'"> · {{ plural(r.vozes, 'voz', 'vozes') }}</small>
          <small v-if="resumoDasVersoes(r)"> · {{ plural(resumoDasVersoes(r), 'versão', 'versões') }}</small>
          <small v-if="r.emParte"> · em parte (o resto amanhã)</small>
          <small v-if="r.motivo || MOTIVOS[r.status]"> · {{ r.motivo || MOTIVOS[r.status] }}</small>
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.escolhas { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.completado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.erro .selo, .ficha-lenta .selo { border-color: rgba(var(--alerta-erro-rgb), 0.5); color: rgb(var(--alerta-erro-rgb)); }
</style>
