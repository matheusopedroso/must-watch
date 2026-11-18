<script setup>
/*
 * Admin → Especiais → seção de dubladores → "Pelo título": escolhe um título (um da página ou
 * qualquer outro, pela busca) e mostra quem dubla quem nele, com a dublagem do app
 * (dublagens/{obra}: 1 leitura) e o elenco do TMDB (em cache), na ordem dos créditos. Com mais de
 * uma dublagem na ficha, escolhe qual. Tocar numa voz a adiciona (com "Personagem em Título" na
 * linha de baixo do retrato); "Adicionar todas" põe as que faltam (emite a lista de uma vez).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref } from 'vue'
import CampoBusca from './CampoBusca.vue'
import { imagem } from '@/services/tmdb/imagens'
import { elencosDoTitulo } from '@/utils/cartaoDivulgacao'
import { vozesDoElenco } from '@/utils/especiais'
import { useFotosDasVozes } from '@/composables/useFotosDasVozes'
import CampoSelect from '@/components/campos/CampoSelect.vue'

const props = defineProps({
  titulosDaPagina: { type: Array, default: () => [] }, // [{ chave, tipo, id, titulo, poster }]
  jaTem: { type: Function, default: () => false }, // (voz) → já está na seção?
  cheio: { type: Boolean, default: false },
})
const emit = defineEmits(['escolher'])

const titulo = ref(null)
const elencos = ref([])
const versao = ref('')
const carregando = ref(false)
let rodada = 0

async function abrir(m) {
  const minha = ++rodada
  titulo.value = m
  elencos.value = []
  carregando.value = true
  try {
    const [{ carregarDublagens }, { detalhes }] = await Promise.all([import('@/repositorios/dublagens/obra'), import('@/services/tmdb/detalhes')])
    const [ficha, dublagem] = await Promise.all([detalhes(m.tipo, m.id, { comNotas: false }), carregarDublagens(m.chave)])
    if (minha !== rodada) return
    elencos.value = elencosDoTitulo({
      atores: dublagem.atores,
      elenco: [...(ficha.elenco || []), ...(ficha.elencoSecundario || [])],
      versoes: dublagem.ficha?.versoes || [],
      max: 24,
    })
    versao.value = elencos.value[0]?.id || ''
  } catch {
    if (minha === rodada) elencos.value = []
  }
  if (minha === rodada) carregando.value = false
}

const vozes = computed(() => vozesDoElenco(elencos.value.find((e) => e.id === versao.value)?.linhas || [], titulo.value?.titulo || ''))
const faltam = computed(() => vozes.value.filter((v) => !props.jaTem(v)))
const fotoDaVoz = useFotosDasVozes(() => vozes.value)

async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}
</script>

<template>
  <div class="d-grid gap-sx">
    <div v-if="titulosDaPagina.length" class="d-flex flex-wrap gap-sx" role="group" aria-label="Títulos desta página">
      <button
        v-for="t in titulosDaPagina"
        :key="t.chave"
        type="button"
        class="chip"
        :class="{ ativo: titulo?.chave === t.chave }"
        @click="abrir(t)"
      >{{ t.titulo }}</button>
    </div>
    <CampoBusca :buscar="buscarTitulos" rotulo="Buscar título para ver as vozes" placeholder="Ou busque outro título…" imagens="poster" fechar-ao-escolher @escolher="abrir" />

    <template v-if="titulo">
      <div class="d-flex flex-wrap align-center gap-sx">
        <img v-if="titulo.poster" class="poster radius-sx" :src="imagem(titulo.poster, 'c')" alt="" />
        <strong>{{ titulo.titulo }}</strong>
        <CampoSelect v-if="elencos.length > 1" v-model="versao" class="vozes-versao" compacto rotulo="Qual dublagem" :opcoes="elencos.map((e) => ({ valor: e.id, rotulo: [e.estudio, e.ano].filter(Boolean).join(' · ') || 'Dublagem' }))" />
        <button v-if="faltam.length > 1" class="btn-secundario pequeno m-l-auto" type="button" :disabled="cheio" @click="emit('escolher', faltam)">
          Adicionar todas ({{ faltam.length }})
        </button>
      </div>
      <p v-if="carregando" class="aviso m-0" aria-busy="true">Buscando as vozes…</p>
      <EstadoVazio v-else-if="!vozes.length" compacto texto="Sem dublagem cadastrada para este título." />
      <ul v-else class="grade-vozes lista-limpa d-grid gap-sx m-0">
        <li v-for="v in vozes" :key="v.id">
          <button class="voz d-flex align-center gap-sx p-sx radius-sx" type="button" :disabled="jaTem(v) || cheio" @click="emit('escolher', v)">
            <img v-if="fotoDaVoz(v)" class="foto radius-full" :src="imagem(fotoDaVoz(v), 'c')" alt="" loading="lazy" referrerpolicy="no-referrer" />
            <span v-else class="foto radius-full" aria-hidden="true" />
            <span class="d-grid">
              <strong>{{ v.nome }}</strong>
              <small>{{ jaTem(v) ? 'já está' : v.resumo }}</small>
            </span>
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.aviso { color: var(--muted); font-size: 0.75rem; }
.poster { width: 32px; aspect-ratio: 2 / 3; object-fit: cover; }
.grade-vozes { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
.voz { width: 100%; border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); color: var(--cream); font: inherit; font-size: 0.8125rem; text-align: left; cursor: pointer; }
.voz:hover:not(:disabled), .voz:focus-visible { border-color: rgba(var(--gold-rgb), 0.6); }
.voz:disabled { opacity: 0.5; cursor: default; }
.voz small { color: var(--muted); font-size: 0.75rem; }
.foto { width: 40px; height: 40px; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
</style>
