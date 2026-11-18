<script setup>
/*
 * Admin → Base de dados: números da base de dublagem (obras, vínculos, estúdio, origem).
 * Lê indices/cobertura (1 leitura), calculado pelo servidor todo domingo a partir de
 * dublagens/ (antes, cada clique lia a coleção inteira). A comparação com a wiki
 * consulta a API da wiki só ao pedir (não usa o Firestore).
 */
import Carregando from '@/components/Carregando.vue'
import { computed, onMounted, ref } from 'vue'
import { carregarCobertura } from '@/repositorios/indices'
import { CATEGORIAS_DA_WIKI } from '@/utils/importacaoLote'
import { contarPaginasDasCategorias } from '@/services/dublagemWiki/api'
import { ROTULO_ORIGEM } from '@/utils/origemDublagem'
import { useUiStore } from '@/stores/ui'
import { dataHora } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const ui = useUiStore()
const dados = ref(null)
const carregando = ref(true)
const consultandoWiki = ref(false)
const wiki = ref(null) // { 'Filmes': n, ... } páginas de obra por categoria da wiki

// as mesmas categorias da importação em lote (utils/importacaoLote.js)
const CATEGORIAS_WIKI = CATEGORIAS_DA_WIKI.map((c) => c.nome)

onMounted(async () => {
  try {
    dados.value = await carregarCobertura()
  } catch (e) {
    console.warn('[Must Watch] Não foi possível ler a cobertura:', e)
  } finally {
    carregando.value = false
  }
})

async function compararComWiki() {
  if (consultandoWiki.value) return
  consultandoWiki.value = true
  try {
    wiki.value = await contarPaginasDasCategorias(CATEGORIAS_WIKI)
  } catch (e) {
    ui.avisar(`Não foi possível consultar a wiki (${e?.message || e})`)
  } finally {
    consultandoWiki.value = false
  }
}

const atualizado = computed(() => dataHora(dados.value?.atualizadoEm))
const n = (v) => numero(v)
const pct = (parte, total) => (total ? Math.round((parte / total) * 100) : 0)
// títulos com dublagem na wiki que ainda não estão no app (estimativa: as categorias
// podem se sobrepor e nem toda página casa com um título do TMDB)
const totalWiki = computed(() => (wiki.value ? Object.values(wiki.value).reduce((a, b) => a + b, 0) : 0))
const faltam = computed(() => Math.max(0, totalWiki.value - (dados.value?.obrasWiki || 0)))

const origens = computed(() => {
  if (!dados.value) return []
  const total = dados.value.vinculos
  return Object.entries(dados.value.porOrigem)
    .filter(([, v]) => v)
    .map(([chave, v]) => ({ rotulo: ROTULO_ORIGEM[chave] || 'Sem origem', valor: v, pct: pct(v, total), chave }))
    .sort((a, b) => b.valor - a.valor)
})
</script>

<template>
  <section class="cartao">
    <h2>Cobertura da dublagem</h2>
    <p class="texto">
      Quanto da base já está cadastrado e de onde vieram os vínculos. Atualizado sozinho todo domingo{{ atualizado ? ` (último: ${atualizado})` : '' }}.
    </p>

    <Carregando v-if="carregando" texto="Carregando…" />
    <p v-else-if="!dados" class="texto">Ainda sem números: eles são calculados na reconstrução semanal (domingo, 4h).</p>

    <template v-if="dados">
      <div class="numeros">
        <div><strong>{{ n(dados.obras) }}</strong><span>obras ({{ n(dados.filmes) }} filmes · {{ n(dados.series) }} séries)</span></div>
        <div><strong>{{ n(dados.vinculos) }}</strong><span>vínculos ator → dublador</span></div>
        <div><strong>{{ n(dados.dubladores) }}</strong><span>dubladores diferentes</span></div>
        <div><strong>{{ pct(dados.comEstudio, dados.vinculos) }}%</strong><span>com estúdio ({{ n(dados.comEstudio) }})</span></div>
        <div v-if="dados.obrasDublanet"><strong>{{ n(dados.obrasDublanet) }}</strong><span>obras com ficha do DubLanet (crédito com link)</span></div>
      </div>

      <template v-if="wiki">
        <p class="texto subtitulo">Na Dublagem Wiki</p>
        <div class="numeros">
          <div class="destaque-faltam">
            <strong>≈ {{ n(faltam) }}</strong>
            <span>títulos ainda não importados ({{ pct(dados.obrasWiki, totalWiki) }}% feito)</span>
          </div>
          <div><strong>{{ n(dados.obrasWiki) }}</strong><span>importados da wiki</span></div>
          <div><strong>{{ n(totalWiki) }}</strong><span>páginas de obras na wiki</span></div>
        </div>
        <ul class="legenda categorias">
          <li v-for="(qtd, nome) in wiki" :key="nome">{{ nome }} · {{ n(qtd) }}</li>
        </ul>
        <p class="texto nota">
          Estimativa: uma obra pode estar em mais de uma categoria e nem toda página tem dublagem
          ou casa com um título do TMDB.
        </p>
      </template>

      <p class="texto subtitulo">Origem dos vínculos</p>
      <div class="barra-origem" role="img" :aria-label="origens.map((o) => `${o.rotulo} ${o.pct}%`).join(', ')">
        <span v-for="o in origens" :key="o.chave" :class="`o-${o.chave}`" :style="{ width: `${o.pct}%` }" />
      </div>
      <ul class="legenda">
        <li v-for="o in origens" :key="o.chave"><i :class="`o-${o.chave}`" />{{ o.rotulo }} · {{ n(o.valor) }} ({{ o.pct }}%)</li>
      </ul>
    </template>

    <button v-if="dados && !wiki" class="btn-secundario" type="button" :disabled="consultandoWiki" @click="compararComWiki">
      {{ consultandoWiki ? 'Consultando a wiki…' : 'Comparar com a wiki' }}
    </button>
  </section>
</template>

<style scoped>
.numeros { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; margin-bottom: 16px; }
.numeros div { display: grid; gap: 4px; padding: 16px; border-radius: var(--raio); background: rgba(var(--cream-rgb), 0.04); }
.numeros strong { font-family: var(--display); font-size: 1.375rem; color: var(--gold); }
.numeros span { color: var(--muted); font-size: 0.75rem; }
.subtitulo { margin-bottom: 8px; }
.nota { font-size: var(--texto-min); }
.categorias { margin-top: 0; }
.destaque-faltam strong { color: var(--cream); }
.barra-origem { display: flex; height: 10px; overflow: hidden; border-radius: var(--raio-pilula); background: rgba(var(--cream-rgb), 0.08); }
.legenda { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 8px 0 16px; padding: 0; list-style: none; color: var(--muted); font-size: 0.75rem; }
.legenda i { display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 2px; vertical-align: -1px; }
.o-manual { background: var(--gold); }
.o-ficha { background: var(--origem-ficha); }
.o-sugestao { background: var(--teal); }
.o-wiki { background: var(--origem-wiki); }
.o-dublanet { background: var(--origem-dublanet); }
.o-sem { background: rgba(var(--cream-rgb), 0.3); }
</style>
