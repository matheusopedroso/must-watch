<script setup>
/*
 * Divulgação → Cartões → Um estúdio: escolhe o estúdio (busca na lista de estúdios que o app já
 * guarda por 1 dia) e quais títulos entram (até 6; já vêm marcados os com mais vozes do estúdio).
 * Escolher custa 1 leitura (o resumo do estúdio, o mesmo da página dele: estudios.carregarObras).
 * Emite { id, nome, logo, titulos, vozes, obras: [{ chave, titulo, poster }], posteres } ou null
 * (posteres: os pôsteres do estúdio para o mosaico do fundo, até 20).
 * ?estudio={slug} (o "Cartão" de Divulgação → Contatos) já abre com ele escolhido.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useEstudiosStore } from '@/stores/estudios'
import { buscarEstudios } from '@/utils/contatosDivulgacao'
import { MAX_OBRAS_DA_VOZ, titulosDoEstudio } from '@/utils/cartaoDivulgacao'

const emit = defineEmits(['update:estudio'])
const estudios = useEstudiosStore()
const route = useRoute()
const pedido = typeof route.query.estudio === 'string' ? route.query.estudio : ''

const escolhido = ref(null) // { id, nome, logo, titulos, vozes }
const candidatos = ref([])
const marcados = ref([])
const carregando = ref(false)
const busca = ref('')

watch(busca, (t) => { if (t.trim().length >= 2) estudios.carregar() })
const achados = computed(() => buscarEstudios(estudios.itens, busca.value))

async function usar(slug) {
  busca.value = ''
  carregando.value = true
  try {
    const [r, lista] = await Promise.all([estudios.carregarObras(slug), estudios.carregar()])
    const daLista = (lista || []).find((e) => e.id === slug) || {}
    const nome = r?.nome || daLista.nome || slug
    candidatos.value = titulosDoEstudio(r?.obras, r?.dubladores)
    marcados.value = candidatos.value.slice(0, MAX_OBRAS_DA_VOZ).map((o) => o.chave)
    escolhido.value = {
      id: slug, nome, logo: r?.estudo?.logo || daLista.logo || null,
      titulos: (r?.obras || []).length || daLista.obras || 0,
      vozes: (r?.dubladores || []).length || daLista.vozes || 0,
    }
  } catch {
    escolhido.value = null
    candidatos.value = []
  } finally {
    carregando.value = false
  }
}
onMounted(() => { if (pedido) usar(pedido) })

// os mais conhecidos nem sempre estão entre os primeiros: busca pelo título
const buscaTitulo = ref('')
const visiveis = computed(() => {
  const termo = buscaTitulo.value.trim().toLocaleLowerCase('pt-BR')
  const lista = termo ? candidatos.value.filter((o) => o.titulo.toLocaleLowerCase('pt-BR').includes(termo)) : candidatos.value
  // os marcados sempre aparecem; o resto, até 30
  const marcadosFora = candidatos.value.filter((o) => marcados.value.includes(o.chave) && !lista.includes(o))
  return [...marcadosFora, ...lista].slice(0, 30 + marcadosFora.length)
})
function alternar(o) {
  if (marcados.value.includes(o.chave)) marcados.value = marcados.value.filter((c) => c !== o.chave)
  else if (marcados.value.length < MAX_OBRAS_DA_VOZ) marcados.value = [...marcados.value, o.chave]
}

const estudio = computed(() => (escolhido.value
  ? {
      ...escolhido.value,
      obras: marcados.value.map((c) => candidatos.value.find((o) => o.chave === c)).filter(Boolean),
      posteres: candidatos.value.slice(0, 20).map((o) => o.poster),
    }
  : null))
watch(estudio, (e) => emit('update:estudio', e), { immediate: true, deep: true })

const faltando = computed(() => {
  if (carregando.value) return 'Carregando o estúdio…'
  if (!escolhido.value) return 'Escolha um estúdio.'
  if (!candidatos.value.length) return 'Esse estúdio ainda não tem títulos com pôster no app.'
  if (!marcados.value.length) return 'Marque pelo menos um título.'
  return ''
})
defineExpose({ faltando })
</script>

<template>
  <div class="d-grid gap-default">
    <label class="d-grid gap-sx busca">
      <span class="legenda txt-color-muted rotulo-caps">{{ escolhido ? 'Outro estúdio' : 'Estúdio' }}</span>
      <input v-model="busca" class="campo w-full" type="search" placeholder="Nome do estúdio" />
    </label>
    <div v-if="achados.length" class="d-flex flex-wrap gap-sx">
      <button v-for="e in achados" :key="e.id" class="chip" :class="{ ativo: escolhido?.id === e.id }" type="button" @click="usar(e.id)">
        {{ e.nome }}<template v-if="e.obras"> · {{ e.obras }}</template>
      </button>
    </div>

    <div v-if="candidatos.length" class="d-grid gap-sx">
      <span class="legenda txt-color-muted rotulo-caps">Títulos de {{ escolhido.nome }} ({{ marcados.length }}/{{ MAX_OBRAS_DA_VOZ }})</span>
      <input v-model="buscaTitulo" class="campo w-full busca" type="search" placeholder="Buscar pelo título" aria-label="Buscar título do estúdio" />
      <div class="d-flex flex-wrap gap-sx titulos">
        <button
          v-for="o in visiveis"
          :key="o.chave"
          class="chip"
          :class="{ ativo: marcados.includes(o.chave) }"
          type="button"
          :aria-pressed="marcados.includes(o.chave)"
          @click="alternar(o)"
        >{{ o.titulo }}<small v-if="o.ano" class="ano"> · {{ o.ano }}</small></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.busca { max-width: 360px; }
.titulos { max-height: 200px; overflow-y: auto; }
.chip .ano { opacity: 0.7; font-weight: 600; }
</style>
