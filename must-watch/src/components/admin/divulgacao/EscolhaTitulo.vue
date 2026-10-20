<script setup>
/*
 * Divulgação → Dublagens de um título: busca o título no TMDB e monta as versões da dublagem
 * (dublagens/{obra}: a ficha e quem dubla quem) com o elenco do TMDB, na ordem dos créditos
 * (utils/cartaoDivulgacao.js → versoesDoCartao). Custa 1 leitura do banco + a ficha do TMDB
 * (em cache). Emite { titulo, ano, poster, animacao, versoes } ou null.
 */
import { computed, ref, watch } from 'vue'
import { buscar } from '@/services/tmdb/busca'
import { detalhes } from '@/services/tmdb/detalhes'
import { versoesDoCartao } from '@/utils/cartaoDivulgacao'

const emit = defineEmits(['update:obra'])

const busca = ref('')
const resultados = ref([])
const escolhido = ref(null)
const obra = ref(null)
const carregando = ref(false)
const aviso = ref('')

let relogio = null
let pedido = 0
watch(busca, (t) => {
  clearTimeout(relogio)
  if (t.trim().length < 2) { resultados.value = []; return }
  relogio = setTimeout(async () => {
    const meu = ++pedido
    try {
      const r = await buscar(t.trim())
      if (meu === pedido) resultados.value = r.midias.slice(0, 6)
    } catch { if (meu === pedido) resultados.value = [] }
  }, 400)
})

async function escolher(m) {
  escolhido.value = m
  busca.value = ''
  resultados.value = []
  obra.value = null
  aviso.value = ''
  carregando.value = true
  try {
    const { carregarDublagensFirebase } = await import('@/services/firebase/dublagens/obra')
    const [ficha, dublagem] = await Promise.all([detalhes(m.tipo, m.id, { comNotas: false }), carregarDublagensFirebase(m.chave)])
    const versoes = versoesDoCartao({
      atores: dublagem.atores,
      elenco: [...(ficha.elenco || []), ...(ficha.elencoSecundario || [])],
      versoes: dublagem.ficha?.versoes || [],
    })
    if (!versoes.length) {
      aviso.value = (dublagem.ficha?.versoes?.length || 0) < 2
        ? 'Esse título tem só uma dublagem no app (ou a ficha ainda não separa as versões).'
        : 'As versões ainda não têm as vozes marcadas (use "Completar versões pela wiki").'
      return
    }
    // animação: a foto do ator no TMDB é a de quem fez a voz original, não do personagem (o vídeo usa o pôster)
    const animacao = (ficha.generoIds || m.generoIds || []).map(Number).includes(16)
    obra.value = { titulo: m.titulo, ano: m.ano || '', poster: m.poster || null, animacao, versoes }
  } catch (e) {
    aviso.value = `Não foi possível carregar (${e?.message || e}).`
  } finally {
    carregando.value = false
  }
}
watch(obra, (o) => emit('update:obra', o), { immediate: true })

const faltando = computed(() => (carregando.value ? 'Carregando as dublagens…' : obra.value ? '' : aviso.value || 'Busque um título com mais de uma dublagem.'))
defineExpose({ faltando })
</script>

<template>
  <div class="d-grid gap-sx escolha">
    <label class="d-grid gap-sx">
      <span class="legenda txt-color-muted">Título{{ escolhido ? `: ${escolhido.titulo}${escolhido.ano ? ` (${escolhido.ano})` : ''}` : '' }}</span>
      <input v-model="busca" class="campo w-full" type="search" placeholder="Ex.: O Estranho Mundo de Jack" />
    </label>
    <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
      <button v-for="m in resultados" :key="m.chave" class="chip" type="button" @click="escolher(m)">{{ m.titulo }}<template v-if="m.ano"> ({{ m.ano }})</template></button>
    </div>
    <small v-if="aviso" class="aviso" role="status">{{ aviso }}</small>
    <small v-else-if="obra" class="dica">{{ obra.versoes.length }} dublagens: {{ obra.versoes.map((v) => v.estudio).join(' · ') }}</small>
  </div>
</template>

<style scoped>
.escolha { max-width: 520px; }
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.aviso { color: #d98a78; font-size: 12px; line-height: 1.4; }
</style>
