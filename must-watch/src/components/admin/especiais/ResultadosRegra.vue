<script setup>
/*
 * Admin → Especiais → a parte automática de uma seção: o que a regra acha agora no TMDB (em cache),
 * atualizado sozinho quando um filtro muda. Em cada pôster:
 *   Fixar   passa o título para "À mão" (vai para o começo da faixa e fica mesmo que a regra mude)
 *   Cena    usa a cena dele no topo da página
 *   Tirar   o título sai da automática (regra.excluir); "Devolver" o traz de volta
 * Os que já estão à mão aparecem marcados.
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { regraTemFiltro } from '@/utils/especiais'

const props = defineProps({
  regra: { type: Object, required: true },
  manuais: { type: Array, default: () => [] }, // as chaves já escolhidas à mão
  fundo: { type: String, default: null }, // a cena do topo, para marcar
})
const emit = defineEmits(['fixar', 'excluir', 'devolver', 'capa'])

const resultados = ref([])
const carregando = ref(false)
let rodada = 0
const buscar = useDebounceFn(async () => {
  const minha = ++rodada
  try {
    const { carregarSecaoDaRegra } = await import('@/services/especiais')
    const lista = await carregarSecaoDaRegra(props.regra)
    if (minha !== rodada) return
    resultados.value = lista
  } catch {
    if (minha === rodada) resultados.value = []
  }
  if (minha === rodada) carregando.value = false
}, 600)

// só o que muda a consulta (tirar e devolver não buscam de novo)
const consulta = computed(() => {
  const { excluir: _fora, ...resto } = props.regra || {}
  return JSON.stringify(resto)
})
watch(consulta, () => {
  if (!regraTemFiltro(props.regra)) { rodada += 1; resultados.value = []; carregando.value = false; return }
  carregando.value = true
  buscar()
}, { immediate: true })

const excluidos = computed(() => new Set(props.regra.excluir || []))
const aMao = computed(() => new Set(props.manuais))
const valendo = computed(() => resultados.value.filter((m) => !excluidos.value.has(m.chave) && !aMao.value.has(m.chave)).length)
</script>

<template>
  <div class="d-grid gap-sx">
    <p v-if="!regraTemFiltro(regra)" class="vazio m-0">Escolha uma palavra-chave ou um gênero para ver os títulos.</p>
    <Carregando v-else-if="carregando && !resultados.length" texto="Buscando no TMDB…" />
    <EstadoVazio v-else-if="!resultados.length" compacto texto="Nada com essa regra. Tente outra palavra ou menos gêneros." />
    <template v-else>
      <p class="vazio m-0">
        {{ valendo }} {{ valendo === 1 ? 'título entra' : 'títulos entram' }} pela automática, depois dos escolhidos à mão (numa faixa, até 20 no total; em grade, até 40).
        <span v-if="carregando"> Atualizando…</span>
      </p>
      <ul class="grade-resultados lista-limpa d-grid gap-sx m-0">
        <li v-for="m in resultados" :key="m.chave" class="resultado d-grid gap-sx" :class="{ fora: excluidos.has(m.chave), 'a-mao': aMao.has(m.chave) }">
          <span class="capa position-relative overflow-hidden radius-sx">
            <img :src="imagem(m.poster, 'c')" :alt="m.titulo" loading="lazy" />
            <span v-if="aMao.has(m.chave)" class="selo radius-pilula">à mão</span>
            <span v-else-if="excluidos.has(m.chave)" class="selo radius-pilula">tirado</span>
            <span v-if="fundo && m.fundo === fundo" class="selo cena radius-pilula">no topo</span>
          </span>
          <small class="nome" :title="m.titulo">{{ m.titulo }}<template v-if="m.ano"> · {{ m.ano }}</template></small>
          <span class="d-flex gap-sx">
            <template v-if="excluidos.has(m.chave)">
              <button class="botao-icone" type="button" :aria-label="`Devolver ${m.titulo}`" title="Devolver" @click="emit('devolver', m.chave)">↺</button>
            </template>
            <template v-else>
              <button class="botao-icone" type="button" :disabled="aMao.has(m.chave)" :aria-label="`Fixar ${m.titulo} à mão`" title="Fixar à mão (vai para o começo)" @click="emit('fixar', m)">
                <IconeApp nome="mais" />
              </button>
              <button v-if="m.fundo" class="botao-icone" :class="{ ativa: m.fundo === fundo }" type="button" :aria-label="`Usar a cena de ${m.titulo} no topo`" title="Usar a cena no topo" @click="emit('capa', m.fundo === fundo ? null : m.fundo)">
                <IconeApp nome="imagem" />
              </button>
              <button v-if="!aMao.has(m.chave)" class="botao-icone perigo" type="button" :aria-label="`Tirar ${m.titulo} da automática`" title="Tirar" @click="emit('excluir', m.chave)">
                <IconeApp nome="excluir" />
              </button>
            </template>
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.vazio { color: var(--muted); font-size: 0.75rem; }
.grade-resultados { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }
.capa { display: block; aspect-ratio: 2 / 3; background: rgba(var(--cream-rgb), 0.06); }
.capa img { width: 100%; height: 100%; object-fit: cover; }
.selo { position: absolute; top: 8px; left: 8px; padding: 0 8px; background: rgba(var(--ink-rgb), 0.85); color: var(--cream); font-size: 0.75rem; font-weight: 700; }
.selo.cena { top: auto; bottom: 8px; background: var(--gold); color: var(--sobre-destaque); }
.nome { overflow: hidden; color: var(--cream); font-size: 0.75rem; text-overflow: ellipsis; white-space: nowrap; }
.resultado.fora .capa { opacity: 0.35; filter: grayscale(1); }
.resultado.a-mao .capa { outline: 2px solid var(--gold); outline-offset: -2px; }
</style>
