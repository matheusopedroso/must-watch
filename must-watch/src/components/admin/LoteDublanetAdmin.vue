<script setup>
/*
 * Admin → Visão geral → "Lote do DubLanet": o andamento do lote automático (scripts/rodadaLoteDublanet.cjs, de
 * hora em hora, dentro da franquia grátis) e o botão de pausar/retomar. Lê só o resumo pequeno (admin/lote: 1 leitura
 * ao abrir); pausar grava só o campo pausado (firestore.rules) e vale a partir da próxima rodada.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import Carregando from '@/components/Carregando.vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { lerLoteDublanet, pausarLoteDublanet } from '@/repositorios/consumoFirestore'
import { useUiStore } from '@/stores/ui'
import { LIMITE_DO_LOTE } from '@/utils/loteDublanet'
import { numero, plural } from '@/utils/numeros'
import { diaMesHora } from '@/utils/datas'
import { diaDaCota } from '@/utils/consumoFirestore'

const ui = useUiStore()
const lote = ref(null)
const carregando = ref(true)
const mexendo = ref(false)

async function ler() {
  try {
    lote.value = await lerLoteDublanet()
  } catch {
    lote.value = null
  } finally {
    carregando.value = false
  }
}
onMounted(ler)

async function alternar() {
  if (mexendo.value || !lote.value) return
  mexendo.value = true
  const pausar = !lote.value.pausado
  try {
    await pausarLoteDublanet(pausar)
    lote.value = { ...lote.value, pausado: pausar }
    ui.avisar(pausar ? 'Lote pausado: a próxima rodada não começa.' : 'Lote retomado: volta na próxima rodada (de hora em hora).')
  } catch (erro) {
    ui.avisar(`Não deu para ${pausar ? 'pausar' : 'retomar'} (${erro?.message || erro}).`, { icone: 'aviso' })
  } finally {
    mexendo.value = false
  }
}

const totais = computed(() => lote.value?.totais || {})
// o gasto de hoje só vale se a última rodada foi no dia da cota de hoje (vira à meia-noite do Pacífico)
const hoje = computed(() => (lote.value?.hoje?.dia === diaDaCota(Date.now()) ? lote.value.hoje.gravacoes || 0 : 0))
const ultima = computed(() => lote.value?.ultimaRodada || null)
const ultimas = computed(() => (lote.value?.ultimas || []).map((u) => {
  const [tipo, id] = String(u.chave).split(':')
  return { ...u, tipo, id }
}))
const temDados = computed(() => lote.value && (lote.value.naFila != null || ultima.value))
</script>

<template>
  <section class="d-grid gap-sx" aria-labelledby="lote-dublanet">
    <div class="barra-filtros">
      <h2 id="lote-dublanet" class="grupo-titulo">Lote do DubLanet</h2>
      <span v-if="lote" class="selo" :class="{ pausado: lote.pausado }">{{ lote.pausado ? 'Pausado' : 'De hora em hora' }}</span>
      <button v-if="temDados" class="btn-secundario m-l-auto" type="button" :aria-busy="mexendo" :disabled="mexendo" @click="alternar">
        {{ lote.pausado ? 'Retomar' : 'Pausar' }}
      </button>
    </div>

    <Carregando v-if="carregando" texto="Carregando…" />
    <p v-else-if="!temDados" class="vazio-lista">O lote ainda não rodou. A fila é montada pelo workflow "Simular o Lote do DubLanet".</p>
    <div v-else class="cartao d-grid gap-default p-default">
      <div class="numeros d-grid gap-default">
        <div class="d-grid">
          <strong class="valor">{{ numero(totais.importadas || 0) }}</strong>
          <small class="txt-color-muted">obras importadas · {{ plural(totais.vozes || 0, 'voz', 'vozes') }}</small>
        </div>
        <div class="d-grid">
          <strong class="valor">{{ numero(lote.naFila || 0) }}</strong>
          <small class="txt-color-muted">na fila (a mais popular primeiro)</small>
        </div>
        <div class="d-grid">
          <strong class="valor">{{ numero(hoje) }}</strong>
          <small class="txt-color-muted">gravações hoje · limite do lote {{ numero(LIMITE_DO_LOTE) }}</small>
        </div>
      </div>

      <p v-if="ultima" class="rodada m-0 txt-color-muted">
        Última rodada: {{ diaMesHora(ultima.em) }} · {{ plural(ultima.importadas ?? 0, 'importada', 'importadas') }}<template v-if="ultima.parou"> · parou: {{ ultima.parou }}</template>
      </p>
      <CaixaAviso v-if="lote.pausado" tipo="atencao" titulo="Pausado">As rodadas não começam até você retomar.</CaixaAviso>

      <div v-if="ultimas.length" class="d-grid gap-sx">
        <h3 class="subtitulo m-0">Últimas importadas</h3>
        <ul class="lista d-grid gap-sx m-0 p-0">
          <li v-for="u in ultimas" :key="u.chave" class="d-flex flex-wrap align-center gap-sx">
            <RouterLink :to="{ name: 'detalhes', params: { tipo: u.tipo, id: u.id }, query: { aba: 'elenco' } }"><NomeDaObra :chave="u.chave" :titulo="u.titulo" /></RouterLink>
            <small class="txt-color-muted">{{ u.tipo === 'serie' ? 'Série' : 'Filme' }} · {{ plural(u.vozes || 0, 'voz', 'vozes') }}<template v-if="u.em"> · importada em {{ diaMesHora(u.em) }}</template></small>
          </li>
        </ul>
      </div>
      <RouterLink :to="{ name: 'auditoria', query: { aba: 'conferir', fonte: 'dublanet' } }" class="conferir">Ver tudo o que o lote importou →</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.numeros { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
.valor { font-size: 1.5rem; line-height: 1.2; }
.selo { font-size: 0.6875rem; padding: 0 8px; border-radius: 999px; border: 1px solid rgba(var(--cream-rgb), 0.16); color: var(--muted); }
.selo.pausado { border-color: rgba(var(--alerta-atencao-rgb), 0.6); color: rgb(var(--alerta-atencao-rgb)); }
.rodada { font-size: 0.8125rem; }
.subtitulo { font-size: 0.8125rem; color: var(--muted); font-weight: 700; }
.lista { list-style: none; font-size: 0.8125rem; }
.lista a, .conferir { color: var(--gold); text-decoration: none; }
.conferir { font-size: 0.75rem; font-weight: 700; }
</style>
