<script setup>
/*
 * Admin → Auditoria: números da base de dublagem (obras, vínculos, estúdio, origem).
 * Calcula só ao pedir (1 leitura da coleção dublagens).
 */
import { computed, ref } from 'vue'
import { coberturaDublagemFirebase } from '@/services/firebase'
import { contarPaginasDasCategorias } from '@/services/dublagemWiki'
import { ROTULO_ORIGEM } from '@/utils/origemDublagem'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const dados = ref(null)
const calculando = ref(false)
const wiki = ref(null) // { 'Filmes': n, ... } páginas de obra por categoria da wiki

// mesmas categorias da importação em lote
const CATEGORIAS_WIKI = ['Filmes', 'Séries', 'Séries de anime', 'Filmes de anime', 'Séries animadas', 'Filmes de animação']

async function calcular() {
  if (calculando.value) return
  calculando.value = true
  try {
    const [base, categorias] = await Promise.all([coberturaDublagemFirebase(), contarPaginasDasCategorias(CATEGORIAS_WIKI)])
    dados.value = base
    wiki.value = categorias
  } catch (e) {
    ui.avisar(`Não foi possível calcular (${e?.message || e})`)
  } finally {
    calculando.value = false
  }
}

const n = (v) => Number(v || 0).toLocaleString('pt-BR')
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
    <p class="texto">Quanto da base já está cadastrado e de onde vieram os vínculos.</p>

    <template v-if="dados">
      <div class="numeros">
        <div><strong>{{ n(dados.obras) }}</strong><span>obras ({{ n(dados.filmes) }} filmes · {{ n(dados.series) }} séries)</span></div>
        <div><strong>{{ n(dados.vinculos) }}</strong><span>vínculos ator → dublador</span></div>
        <div><strong>{{ n(dados.dubladores) }}</strong><span>dubladores diferentes</span></div>
        <div><strong>{{ pct(dados.comEstudio, dados.vinculos) }}%</strong><span>com estúdio ({{ n(dados.comEstudio) }})</span></div>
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
      <p v-else class="texto nota">Não foi possível consultar a wiki agora.</p>

      <p class="texto subtitulo">Origem dos vínculos</p>
      <div class="barra-origem" role="img" :aria-label="origens.map((o) => `${o.rotulo} ${o.pct}%`).join(', ')">
        <span v-for="o in origens" :key="o.chave" :class="`o-${o.chave}`" :style="{ width: `${o.pct}%` }" />
      </div>
      <ul class="legenda">
        <li v-for="o in origens" :key="o.chave"><i :class="`o-${o.chave}`" />{{ o.rotulo }} · {{ n(o.valor) }} ({{ o.pct }}%)</li>
      </ul>
    </template>

    <button class="btn-secundario" type="button" :disabled="calculando" @click="calcular">
      {{ calculando ? 'Calculando…' : dados ? 'Calcular de novo' : 'Calcular' }}
    </button>
  </section>
</template>

<style scoped>
.numeros { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin-bottom: 18px; }
.numeros div { display: grid; gap: 2px; padding: 12px 14px; border-radius: 12px; background: rgba(244, 237, 224, 0.04); }
.numeros strong { font-family: var(--display); font-size: 22px; color: var(--gold); }
.numeros span { color: var(--muted); font-size: 12px; }
.subtitulo { margin-bottom: 8px; }
.nota { font-size: 11.5px; }
.categorias { margin-top: 0; }
.destaque-faltam strong { color: var(--cream); }
.barra-origem { display: flex; height: 10px; overflow: hidden; border-radius: 999px; background: rgba(244, 237, 224, 0.08); }
.legenda { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 10px 0 16px; padding: 0; list-style: none; color: var(--muted); font-size: 12px; }
.legenda i { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 3px; vertical-align: -1px; }
.o-manual { background: var(--gold); }
.o-ficha { background: #e2a62a; }
.o-sugestao { background: var(--teal); }
.o-wiki { background: #8a7aa8; }
.o-sem { background: rgba(244, 237, 224, 0.3); }
</style>
