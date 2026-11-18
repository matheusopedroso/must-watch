<script setup>
/*
 * Divulgação → um título: busca no TMDB e monta, com o elenco do TMDB na ordem dos créditos e a
 * dublagem do app (dublagens/{obra}: a ficha e quem dubla quem), o que o modelo pede:
 *   modo 'versoes' (padrão)  as dublagens lado a lado (utils/cartaoDivulgacao.js → versoesDoCartao);
 *                            precisa de 2 ou mais. Emite { titulo, ano, poster, animacao, versoes }
 *   modo 'elenco'            quem dubla cada personagem numa dublagem (→ elencosDoTitulo); com mais
 *                            de uma, escolhe qual. Emite { titulo, ano, poster, animacao, elenco }
 *   maxVozes                 quantas vozes do elenco entram (o vídeo: 6; o mosaico da obra: todas)
 *   inicial                  a chave do título ("serie:4608") para já abrir escolhido (o botão da página do título)
 * Custa 1 leitura do banco + a ficha do TMDB (em cache). Emite null enquanto não há o que mostrar.
 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { buscar } from '@/services/tmdb/busca'
import { detalhes } from '@/services/tmdb/detalhes'
import { MAX_VOZES_DO_ELENCO, elencosDoTitulo, versoesDoCartao } from '@/utils/cartaoDivulgacao'

const props = defineProps({
  modo: { type: String, default: 'versoes' },
  maxVozes: { type: Number, default: MAX_VOZES_DO_ELENCO },
  inicial: { type: String, default: '' },
})
const emit = defineEmits(['update:obra'])

const busca = ref('')
const resultados = ref([])
const escolhido = ref(null)
const carregando = ref(false)
const aviso = ref('')
// o que veio do título escolhido (as duas formas: trocar de modo não lê de novo)
const base = shallowRef(null) // { titulo, ano, poster, animacao, versoes, elencos }
const elencoId = ref('')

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
  base.value = null
  aviso.value = ''
  carregando.value = true
  try {
    const { carregarDublagens } = await import('@/repositorios/dublagens/obra')
    const [ficha, dublagem] = await Promise.all([detalhes(m.tipo, m.id, { comNotas: false }), carregarDublagens(m.chave)])
    const dados = {
      atores: dublagem.atores,
      elenco: [...(ficha.elenco || []), ...(ficha.elencoSecundario || [])],
      versoes: dublagem.ficha?.versoes || [],
    }
    // animação: a foto do ator no TMDB é a de quem fez a voz original, não do personagem (o vídeo usa o pôster)
    const animacao = (ficha.generoIds || m.generoIds || []).map(Number).includes(16)
    // a foto de cada dublador é a mesma das telas: a enviada ou a da wiki contam (services/fotosDasVozes.js)
    const { comFotosFinais } = await import('@/services/fotosDasVozes')
    const comFotos = async (grupos) => {
      const linhas = await comFotosFinais(grupos.flatMap((g) => g.linhas))
      let i = 0
      return grupos.map((g) => ({ ...g, linhas: g.linhas.map(() => linhas[i++]) }))
    }
    const [versoes, elencos] = await Promise.all([comFotos(versoesDoCartao(dados)), comFotos(elencosDoTitulo({ ...dados, max: props.maxVozes }))])
    base.value = { titulo: m.titulo, ano: m.ano || '', poster: m.poster || null, animacao, versoes, elencos, totalVersoes: dados.versoes.length }
    // a dublagem mais recente vem marcada (é a que está nos streamings, na maioria das vezes)
    elencoId.value = elencos.at(-1)?.id || ''
  } catch (e) {
    aviso.value = `Não foi possível carregar (${e?.message || e}).`
  } finally {
    carregando.value = false
  }
}

// veio da página do título: abre com ele (a ficha do TMDB fica em cache: escolher não consulta de novo)
onMounted(async () => {
  const [tipo, id] = String(props.inicial || '').split(':')
  if (!['filme', 'serie'].includes(tipo) || !/^\d+$/.test(id || '')) return
  carregando.value = true
  try {
    await escolher(await detalhes(tipo, Number(id), { comNotas: false }))
  } catch (e) {
    aviso.value = `Não foi possível abrir o título (${e?.message || e}).`
    carregando.value = false
  }
})

const elenco = computed(() => base.value?.elencos.find((e) => e.id === elencoId.value) || base.value?.elencos[0] || null)
const semConteudo = computed(() => {
  if (!base.value) return ''
  if (props.modo === 'elenco') return elenco.value ? '' : 'Esse título ainda não tem vozes ligadas ao elenco no app.'
  if (base.value.versoes.length) return ''
  return base.value.totalVersoes < 2
    ? 'Esse título tem só uma dublagem no app (ou a ficha ainda não separa as versões).'
    : 'As versões ainda não têm as vozes marcadas (use "Completar versões pela wiki").'
})
const obra = computed(() => {
  if (!base.value || semConteudo.value) return null
  const { titulo, ano, poster, animacao, versoes } = base.value
  return props.modo === 'elenco' ? { titulo, ano, poster, animacao, elenco: elenco.value } : { titulo, ano, poster, animacao, versoes }
})
watch(obra, (o) => emit('update:obra', o), { immediate: true })

const rotuloDoElenco = (e, i) => (e.id === 'unica' ? 'Dublagem' : `${i + 1}ª · ${e.estudio}${e.ano ? ` (${e.ano})` : ''}`)
const faltando = computed(() => {
  if (carregando.value) return 'Carregando as dublagens…'
  if (obra.value) return ''
  return aviso.value || semConteudo.value || (props.modo === 'elenco' ? 'Busque um título.' : 'Busque um título com mais de uma dublagem.')
})
defineExpose({ faltando })
</script>

<template>
  <div class="d-grid gap-sx escolha">
    <label class="d-grid gap-sx">
      <span class="legenda txt-color-muted rotulo-caps">Título{{ escolhido ? `: ${escolhido.titulo}${escolhido.ano ? ` (${escolhido.ano})` : ''}` : '' }}</span>
      <input v-model="busca" class="campo w-full" type="search" placeholder="Ex.: O Estranho Mundo de Jack" />
    </label>
    <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
      <button v-for="m in resultados" :key="m.chave" class="chip" type="button" @click="escolher(m)">{{ m.titulo }}<template v-if="m.ano"> ({{ m.ano }})</template></button>
    </div>
    <small v-if="aviso || semConteudo" class="aviso" role="status">{{ aviso || semConteudo }}</small>
    <template v-else-if="modo === 'elenco' && base?.elencos.length">
      <div v-if="base.elencos.length > 1" class="d-flex flex-wrap gap-sx" role="group" aria-label="Qual dublagem">
        <button
          v-for="(e, i) in base.elencos" :key="e.id" class="chip" :class="{ ativo: elenco?.id === e.id }" type="button"
          :aria-pressed="elenco?.id === e.id" @click="elencoId = e.id"
        >{{ rotuloDoElenco(e, i) }}</button>
      </div>
      <small class="dica">{{ elenco.linhas.length }} {{ elenco.linhas.length === 1 ? 'personagem com voz' : 'personagens com voz' }}<template v-if="elenco.linhas.length <= 8">: {{ elenco.linhas.map((l) => l.dublador).join(' · ') }}</template></small>
    </template>
    <small v-else-if="obra?.versoes" class="dica">{{ obra.versoes.length }} dublagens: {{ obra.versoes.map((v) => v.estudio).join(' · ') }}</small>
  </div>
</template>

<style scoped>
.escolha { max-width: 520px; }
.aviso { color: var(--erro); font-size: 0.75rem; line-height: 1.4; }
</style>
