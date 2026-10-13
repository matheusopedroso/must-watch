<script setup>
/*
 * Fila de cadastro: títulos populares no Brasil que ainda não têm dublagem no app.
 * Percorre o "populares" do TMDB página a página (20 por vez) e esconde o que já
 * tem dubladores — cada página custa 1 consulta ao TMDB + 1 leitura agrupada no Firestore.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, ref, watch } from 'vue'
import { obrasComDublagemFirebase } from '@/services/firebase/dublagens/importacao'
import { imagem } from '@/services/tmdb/imagens'
import { popularesNoBrasil } from '@/services/tmdb/descoberta'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const tipo = useAbaNaUrl({ validas: ['filme', 'serie'], padrao: 'filme', parametro: 'tipo' })

const faltando = ref([])    // títulos sem dublagem, na ordem de popularidade
const pagina = ref(0)
const totalPaginas = ref(1)
const verificados = ref(0)  // quantos títulos já foram checados
const carregando = ref(false)
let geracao = 0

// carrega páginas até juntar pelo menos `minimo` títulos novos sem dublagem (ou acabar)
async function carregarMais(minimo = 12) {
  if (carregando.value || pagina.value >= totalPaginas.value) return
  const minha = geracao
  carregando.value = true
  try {
    let novos = 0
    while (novos < minimo && pagina.value < totalPaginas.value && pagina.value < 50) {
      const { itens, totalPaginas: total } = await popularesNoBrasil(tipo.value, pagina.value + 1)
      const comDublagem = await obrasComDublagemFirebase(itens.map((m) => m.chave))
      if (minha !== geracao) return
      pagina.value++
      totalPaginas.value = total
      verificados.value += itens.length
      const semDublagem = itens.filter((m) => !comDublagem.has(m.chave))
      faltando.value = [...faltando.value, ...semDublagem]
      novos += semDublagem.length
    }
  } catch (e) {
    ui.avisar(`Não foi possível carregar (${e?.message || e})`)
  } finally {
    if (minha === geracao) carregando.value = false
  }
}

watch(tipo, () => {
  geracao++
  faltando.value = []
  pagina.value = 0
  totalPaginas.value = 1
  verificados.value = 0
  carregando.value = false
  carregarMais()
}, { immediate: true })

const resumo = computed(() => (verificados.value
  ? `${faltando.value.length} sem dublagem entre os ${verificados.value} mais populares`
  : ''))
const podeMais = computed(() => pagina.value < Math.min(totalPaginas.value, 50))
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Fila de dublagem</h2>
      <p class="texto">
        Títulos populares no Brasil que ainda não têm dubladores no app, do mais popular para o menos.
        Abra o título para importar da wiki, colar uma ficha ou cadastrar à mão.
      </p>
      <div class="grupos" role="tablist" aria-label="Tipo">
        <button class="grupo" :class="{ ativo: tipo === 'filme' }" type="button" role="tab" @click="tipo = 'filme'">Filmes</button>
        <button class="grupo" :class="{ ativo: tipo === 'serie' }" type="button" role="tab" @click="tipo = 'serie'">Séries</button>
      </div>
      <p v-if="resumo" class="texto resumo">{{ resumo }}</p>
    </section>

    <section class="cartao">
      <ol v-if="faltando.length" class="fila">
        <li v-for="(m, i) in faltando" :key="m.chave">
          <button class="item" type="button" @click="ui.abrirDetalhes(m)">
            <span class="posicao">{{ i + 1 }}</span>
            <img v-if="m.poster" :src="imagem(m.poster, 'p')" alt="" loading="lazy" />
            <span class="info">
              <strong>{{ m.titulo }}</strong>
              <small>{{ [m.ano, m.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</small>
            </span>
            <IconeApp nome="seta-direita" class="seta" />
          </button>
        </li>
      </ol>
      <p v-else-if="!carregando" class="texto">Nada pendente entre os mais populares. ✓</p>

      <p v-if="carregando" class="texto">Verificando…</p>
      <button v-else-if="podeMais" class="btn-secundario mais" type="button" @click="carregarMais()">Carregar mais</button>
    </section>
  </div>
</template>

<style scoped>
.grupos { display: flex; gap: 8px; }
.grupo {
  padding: 8px 16px; border-radius: 999px; cursor: pointer; border: 1px solid rgba(244, 237, 224, 0.14);
  background: none; color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.grupo.ativo { border-color: var(--gold); color: var(--cream); background: rgba(var(--gold-rgb), 0.08); }
.resumo { margin: 16px 0 0; }
.fila { list-style: none; margin: 0 0 16px; padding: 0; display: grid; gap: 8px; }
.item {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px 16px; border-radius: 12px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.07); background: rgba(244, 237, 224, 0.03); color: inherit; font: inherit; text-align: left;
}
.item:hover { border-color: rgba(var(--gold-rgb), 0.45); }
.posicao { width: 26px; flex: 0 0 auto; color: var(--muted); font-size: 12px; font-weight: 800; text-align: right; }
.item img { width: 34px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; flex: 0 0 auto; }
.info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.info strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info small { color: var(--muted); font-size: 11.5px; }
.seta { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.mais { margin-top: 4px; }
</style>
