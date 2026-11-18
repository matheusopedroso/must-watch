<script setup>
/*
 * Fila de dublagem → Populares: títulos populares no Brasil que ainda não têm dublagem no app.
 * Percorre o "populares" do TMDB página a página (20 por vez) e esconde o que já tem dubladores —
 * cada página custa 1 consulta ao TMDB + 1 leitura agrupada no Firestore.
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref, watch } from 'vue'
import ItemFila from './ItemFila.vue'
import { obrasComDublagem } from '@/repositorios/dublagens/importacao'
import { popularesNoBrasil } from '@/services/tmdb/descoberta'
import { useUiStore } from '@/stores/ui'

const props = defineProps({ tipo: { type: String, default: 'filme' } })
const ui = useUiStore()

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
      const { itens, totalPaginas: total } = await popularesNoBrasil(props.tipo, pagina.value + 1)
      const comDublagem = await obrasComDublagem(itens.map((m) => m.chave))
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

watch(() => props.tipo, () => {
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
  <section class="cartao">
    <p v-if="resumo" class="texto">{{ resumo }}</p>
    <ol v-if="faltando.length" class="fila">
      <li v-for="(m, i) in faltando" :key="m.chave"><ItemFila :midia="m" :posicao="i + 1" /></li>
    </ol>
    <EstadoVazio v-else-if="!carregando" compacto texto="Nada pendente entre os mais populares. ✓" />

    <Carregando v-if="carregando" texto="Verificando…" />
    <button v-else-if="podeMais" class="btn-secundario" type="button" @click="carregarMais()">Carregar mais</button>
  </section>
</template>

<style scoped>
.fila { list-style: none; margin: 0 0 16px; padding: 0; display: grid; gap: 8px; }
</style>
