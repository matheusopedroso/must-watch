<script setup>
/*
 * Admin → Especiais → a cena do topo da página: as cenas dos títulos da página (os escolhidos à mão
 * e os das partes automáticas, pelo mesmo discover do TMDB das seções, em cache), a de qualquer
 * outro título (busca no TMDB) e, do
 * título da cena, as outras cenas dele (TMDB /images, em cache). Sem escolha, vale a automática
 * (utils/especiais.js → fundoDoEspecial: a do primeiro título à mão).
 */
import { computed, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import CampoBusca from './CampoBusca.vue'
import { imagem } from '@/services/tmdb/imagens'
import { cenasDoEspecial, fundoDoEspecial, regraTemFiltro } from '@/utils/especiais'

const props = defineProps({
  especial: { type: Object, required: true },
})
const fundo = defineModel('fundo', { type: String, default: null })

const avulsos = ref([]) // títulos buscados aqui só pela cena

/* o que as partes automáticas acham (o TMDB guarda em cache: as seções já pediram o mesmo) */
const automaticos = ref([])
const regras = computed(() => (props.especial.secoes || []).map((s) => s.regra).filter(regraTemFiltro))
const carregarAutomaticos = useDebounceFn(async () => {
  const { carregarSecaoDaRegra } = await import('@/services/especiais')
  const listas = await Promise.all(regras.value.map((r) => carregarSecaoDaRegra(r)
    .then((l) => l.filter((m) => !(r.excluir || []).includes(m.chave)))
    .catch(() => [])))
  automaticos.value = listas.flat()
}, 800)
watch(() => JSON.stringify(regras.value), carregarAutomaticos, { immediate: true })

const candidatos = computed(() => cenasDoEspecial([...(props.especial.secoes || []), { titulos: avulsos.value }], automaticos.value))
const atual = computed(() => fundoDoEspecial(props.especial))
const daCena = computed(() => candidatos.value.find((c) => c.fundo === atual.value) || null)

/* as outras cenas do título da cena atual */
const outras = ref([])
const carregandoOutras = ref(false)
async function verOutras() {
  const t = daCena.value
  if (!t) return
  carregandoOutras.value = true
  try {
    const { todasAsCenas } = await import('@/services/tmdb/relacionados')
    outras.value = (await todasAsCenas(t.tipo, t.id)).map((c) => c.file_path).filter(Boolean).slice(0, 24)
  } catch {
    outras.value = []
  }
  carregandoOutras.value = false
}
watch(() => daCena.value?.chave, () => { outras.value = [] })

async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.filter((m) => m.fundo).map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}
function usarAvulso(m) {
  if (!avulsos.value.some((a) => a.chave === m.chave)) avulsos.value = [{ chave: m.chave, tipo: m.tipo, id: m.id, titulo: m.titulo, fundo: m.fundo }, ...avulsos.value]
  fundo.value = m.fundo
}
</script>

<template>
  <div class="d-grid gap-sx">
    <div class="d-flex flex-wrap align-center gap-sx">
      <img v-if="atual" class="cena-atual radius-sx" :src="imagem(atual, 'c')" alt="" />
      <span v-else class="cena-atual radius-sx" aria-hidden="true" />
      <span class="d-grid">
        <strong>Cena do topo</strong>
        <small class="aviso">
          {{ fundo ? `Escolhida${daCena ? `: ${daCena.titulo}` : ''}.` : 'Automática: a do primeiro título escolhido à mão.' }}
        </small>
      </span>
      <span class="d-flex flex-wrap gap-sx m-l-auto">
        <button v-if="daCena" class="btn-secundario pequeno" type="button" :disabled="carregandoOutras" @click="verOutras">
          {{ carregandoOutras ? 'Buscando…' : 'Outras cenas deste título' }}
        </button>
        <button v-if="fundo" class="btn-secundario pequeno" type="button" @click="fundo = null">Automática</button>
      </span>
    </div>

    <div v-if="outras.length" class="trilho-cenas d-flex gap-sx" role="list" aria-label="Outras cenas do título">
      <button v-for="c in outras" :key="c" type="button" class="cena p-0 radius-sx" :class="{ ativa: c === atual }" role="listitem" @click="fundo = c">
        <img :src="imagem(c, 'c')" alt="" loading="lazy" />
      </button>
    </div>

    <div v-if="candidatos.length" class="trilho-cenas d-flex gap-sx" role="list" aria-label="Cenas dos títulos da página">
      <button v-for="c in candidatos" :key="c.chave" type="button" class="cena p-0 radius-sx" :class="{ ativa: c.fundo === atual }" :title="c.titulo" role="listitem" @click="fundo = c.fundo">
        <img :src="imagem(c.fundo, 'c')" :alt="c.titulo" loading="lazy" />
      </button>
    </div>
    <p v-else class="aviso m-0">Os títulos das seções aparecem aqui para escolher a cena.</p>

    <CampoBusca :buscar="buscarTitulos" rotulo="Cena de outro título" placeholder="A cena de outro título…" imagens="poster" fechar-ao-escolher @escolher="usarAvulso" />
  </div>
</template>

<style scoped>
.aviso { color: var(--muted); font-size: 12px; }
.cena-atual { width: 160px; aspect-ratio: 16 / 9; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.trilho-cenas { overflow-x: auto; padding-bottom: 8px; }
.cena { flex: 0 0 auto; width: 136px; aspect-ratio: 16 / 9; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; }
.cena img { width: 100%; height: 100%; object-fit: cover; }
.cena.ativa { border-color: var(--gold); }
.cena:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
</style>
