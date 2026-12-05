<script setup>
/*
 * Admin → Base de dados: tamanho dos documentos que crescem com o cadastro (limite de 1 MB cada).
 * Lê indices/saude (1 leitura), gravado pelo servidor na rotina semanal (functions/rotina.js),
 * junto com o resultado da limpeza de vínculos soltos.
 *   - dublador: dubladores/{id} guarda todas as obras dele (fonte de tudo); passou de 1.500, a rotina divide
 *     o índice em partes (functions/dividirIndice.js) e o tamanho mostrado é o de uma parte
 *   - saude.divisao: quem a rotina dividiu neste domingo (ou deixou para o próximo)
 *   - estúdio: maior parte do resumo (o servidor divide sozinho quando cresce)
 *   - índice da Busca: indices/dubladoresBusca (sem fotos se passar de ~900 KB)
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, onMounted, ref } from 'vue'
import { carregarSaude } from '@/repositorios/indices'
import { dataHora } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const saude = ref(null)
const carregando = ref(true)

onMounted(async () => {
  try {
    saude.value = await carregarSaude()
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível ler o tamanho dos documentos:', erro)
  } finally {
    carregando.value = false
  }
})

const limite = computed(() => Number(saude.value?.limite) || 1_048_576)
const kb = (bytes) => `${numero(Math.round(Number(bytes || 0) / 1024))} KB`
const pct = (bytes) => Math.min(100, Math.round((Number(bytes || 0) / limite.value) * 100))
const nivel = (bytes) => (pct(bytes) >= 85 ? 'perigo' : pct(bytes) >= 70 ? 'atencao' : 'ok')

const linhas = computed(() => {
  const s = saude.value
  if (!s) return []
  return [
    ...(s.dubladores || []).slice(0, 3).map((d) => ({
      id: `d-${d.id}`, tipo: 'Dublador', nome: d.nome || d.id, bytes: d.bytes,
      extra: d.partes ? `${numero(d.obras)} vínculos em ${d.partes} partes (o tamanho é o de uma parte)` : `${numero(d.obras)} vínculos`,
    })),
    ...(s.estudios || []).slice(0, 3).map((e) => ({
      id: `e-${e.slug}`, tipo: 'Estúdio', nome: e.slug, bytes: e.maiorParte,
      extra: `${e.partes} ${e.partes === 1 ? 'parte' : 'partes'} · ${kb(e.bytes)} no total`,
    })),
    { id: 'busca', tipo: 'Índice', nome: 'Busca de dubladores', bytes: s.busca?.bytes || 0, extra: '1 documento' },
  ]
})
const atualizado = computed(() => dataHora(saude.value?.atualizadoEm))
const alerta = computed(() => linhas.value.some((l) => nivel(l.bytes) !== 'ok'))
</script>

<template>
  <section class="cartao">
    <h2>Tamanho dos documentos</h2>
    <p class="texto">
      Cada documento do Firestore aceita até 1 MB. Estes são os que crescem com o cadastro.
      Os estúdios e os dubladores se dividem sozinhos (o dublador, ao passar de 1.500 vínculos, na rotina de domingo).
      O índice da Busca pede ajuste quando passa de 50% (chega aviso no seu celular, se ligado em Tema e integrações).
    </p>

    <Carregando v-if="carregando" texto="Carregando…" />
    <p v-else-if="!saude" class="texto">Ainda sem relatório: ele é gerado na reconstrução semanal dos estúdios (domingo, 4h).</p>

    <template v-else>
      <ul class="saude-lista d-grid gap-default m-b-default">
        <li v-for="l in linhas" :key="l.id" class="d-grid gap-sx">
          <div class="d-flex justify-between align-center gap-sx">
            <span class="saude-nome"><small>{{ l.tipo }}</small> {{ l.nome }}</span>
            <strong class="saude-valor" :class="nivel(l.bytes)">{{ kb(l.bytes) }} · {{ pct(l.bytes) }}%</strong>
          </div>
          <span class="barra-progresso grossa saude-barra"><span :class="nivel(l.bytes)" :style="{ width: `${Math.max(pct(l.bytes), 2)}%` }" /></span>
          <small class="saude-extra">{{ l.extra }}</small>
        </li>
      </ul>
      <p class="texto">
        {{ numero(saude.totais?.vinculos) }} vínculos com estúdio · {{ numero(saude.totais?.dubladores) }} dubladores ·
        {{ saude.totais?.estudios }} estúdios. Atualizado em {{ atualizado }}.
        <strong v-if="alerta" class="atencao">Algum documento passou de 70%: vale planejar a divisão.</strong>
      </p>
      <CaixaAviso v-if="saude.divisao?.divididos?.length || saude.divisao?.pulados?.length" tipo="info" titulo="Índices divididos neste domingo" class="m-b-default">
        <template v-if="saude.divisao.divididos.length">
          {{ saude.divisao.divididos.map((d) => `${d.nome} (${numero(d.total)} vínculos em ${d.n} partes)`).join(', ') }}.
        </template>
        <template v-if="saude.divisao.pulados.length">
          {{ saude.divisao.pulados.length }} {{ saude.divisao.pulados.length === 1 ? 'ficou' : 'ficaram' }} para o próximo domingo (alguém gravou no meio).
        </template>
        <template v-if="saude.divisao.restantes">Mais {{ saude.divisao.restantes }} na fila (até 5 por domingo).</template>
      </CaixaAviso>
      <p v-if="saude.limpeza" class="texto">
        Limpeza semanal: {{ saude.limpeza.removidos }} {{ saude.limpeza.removidos === 1 ? 'vínculo solto removido' : 'vínculos soltos removidos' }}
        (estavam na página da pessoa/estúdio, mas não na do título).
        <!-- reparo (functions/repararIndice.js): cria as entradas que faltavam e tira as do ator trocado -->
        <template v-if="saude.limpeza.reparo">
          Reparo: {{ saude.limpeza.reparo.criadas }} {{ saude.limpeza.reparo.criadas === 1 ? 'entrada criada' : 'entradas criadas' }} e
          {{ saude.limpeza.reparo.apagadas }} com ator trocado {{ saude.limpeza.reparo.apagadas === 1 ? 'acertada' : 'acertadas' }}.
          <template v-if="saude.limpeza.reparo.semDados">{{ saude.limpeza.reparo.semDados }} sem dados para refazer (salvar o título de novo corrige).</template>
        </template>
        <template v-else>
          <template v-if="saude.limpeza.revisar">{{ saude.limpeza.revisar }} com ator trocado (não apagados; salvar o título de novo corrige).</template>
          <template v-if="saude.limpeza.faltando">{{ saude.limpeza.faltando }} vínculos de títulos ainda sem entrada no índice.</template>
        </template>
        <strong v-if="saude.limpeza.pulada" class="atencao">
          Pulada: {{ saude.limpeza.orfaos }} vínculos soltos passam do limite de segurança ({{ saude.limpeza.limite }}). Vale conferir.
        </strong>
      </p>
    </template>
  </section>
</template>

<style scoped>
.saude-lista { list-style: none; padding: 0; }
.saude-nome { font-size: 0.8125rem; overflow-wrap: anywhere; }
.saude-nome small { margin-right: 8px; color: var(--muted); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.saude-valor { flex: 0 0 auto; font-size: 0.75rem; }
.saude-extra { color: var(--muted); font-size: var(--texto-min); }
.saude-barra .atencao, .saude-barra .perigo { --barra-cor: var(--erro); }
.saude-valor.ok { color: var(--cream); }
.atencao, .perigo { color: var(--erro); }
</style>
