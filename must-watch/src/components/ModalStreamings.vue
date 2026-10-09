<script setup>
/*
  "Meus streamings" (aberto em Ajustes, ou como pergunta de boas-vindas na Início): a pessoa marca
  os serviços que assina. Eles aparecem primeiro nos cartões (onde assistir) e, com o chip
  "Só nos meus streamings" ligado (Início, Descobrir), as sugestões ficam só neles.
  A seleção fica em config.filtros e acompanha a conta (Firestore).
*/
import { ref, computed, watch } from 'vue'
import ModalBase from './ModalBase.vue'
import { listaProvedores, imagem } from '@/services/tmdb'
import { analisarProvedor } from '@/utils/provedores'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  boasVindas: { type: Boolean, default: false }, // 1ª vez: pergunta, com "Agora não"
})
const emit = defineEmits(['fechar'])

const config = useConfigStore()
const ui = useUiStore()

/* O TMDB ordena de um jeito que nem sempre bate com o que é popular aqui:
   os mais comuns no Brasil vêm primeiro, o resto segue a ordem do TMDB. */
const PRIORITARIOS = [
  'netflix', 'amazon prime video', 'disney plus', 'max', 'hbo max', 'globoplay', 'apple tv+',
  'apple tv', 'paramount plus', 'paramount+', 'mubi', 'claro video', 'looke', 'crunchyroll',
  'telecine play', 'pluto tv',
]
const ordem = (nome) => {
  const i = PRIORITARIOS.indexOf(String(nome).toLowerCase())
  return i === -1 ? 999 : i
}
const LIMITE = 30 // a lista completa do TMDB tem dezenas de serviços pouco usados

const provedores = ref([])
const carregando = ref(false)
const selecionados = ref(new Set())
const busca = ref('')

async function carregar() {
  if (provedores.value.length) return
  carregando.value = true
  try {
    // filmes e séries têm listas um pouco diferentes: junta as duas
    const [filmes, series] = await Promise.all([listaProvedores('filme'), listaProvedores('serie')])
    const porId = new Map()
    for (const p of [...filmes, ...series]) {
      const atual = porId.get(p.id)
      if (!atual || p.prioridade < atual.prioridade) porId.set(p.id, p)
    }
    provedores.value = [...porId.values()]
      .filter((p) => p.logo)
      .sort((a, b) => ordem(a.nome) - ordem(b.nome) || a.prioridade - b.prioridade)
      .map((p) => ({ ...p, ...analisarProvedor(p.nome) }))
  } finally {
    carregando.value = false
  }
}

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return
    selecionados.value = new Set(config.filtros.streamingSelecionados || [])
    busca.value = ''
    carregar()
  },
  { immediate: true },
)

/* sem busca: os principais + os já marcados (mesmo que fora do top); com busca: todos que batem */
const visiveis = computed(() => {
  const termo = busca.value.trim().toLowerCase()
  if (termo) return provedores.value.filter((p) => p.nome.toLowerCase().includes(termo))
  const topo = provedores.value.slice(0, LIMITE)
  const extras = provedores.value.slice(LIMITE).filter((p) => selecionados.value.has(p.id))
  return [...topo, ...extras]
})

function alternar(id) {
  const novo = new Set(selecionados.value)
  if (novo.has(id)) novo.delete(id)
  else novo.add(id)
  selecionados.value = novo
}

const mudou = computed(() => {
  const atual = config.filtros.streamingSelecionados || []
  return atual.length !== selecionados.value.size || atual.some((id) => !selecionados.value.has(id))
})

function aplicar() {
  const ids = [...selecionados.value]
  config.filtros.streamingSelecionados = ids
  config.filtros.streamingAtivo = ids.length > 0
  ui.avisar(
    ids.length
      ? `Mostrando só títulos dos seus ${ids.length} streaming${ids.length > 1 ? 's' : ''} ✓`
      : 'Nenhum streaming marcado — mostrando tudo',
  )
  emit('fechar')
}

/* liga/desliga o filtro sem perder a seleção */
function alternarFiltro() {
  config.filtros.streamingAtivo = !config.filtros.streamingAtivo
  ui.avisar(config.filtros.streamingAtivo ? 'Filtro dos seus streamings ligado' : 'Filtro desligado — mostrando tudo')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Meus streamings" @fechar="emit('fechar')">
    <h2 class="titulo">{{ boasVindas ? 'Quais streamings você assina?' : 'Meus streamings' }}</h2>
    <p class="desc">
      {{ boasVindas ? 'Assim a gente mostra primeiro onde dá para assistir com o que você já tem.' : 'Marque os serviços que você assina.' }}
      Eles aparecem primeiro nos cartões e, com “Só nos meus streamings” ligado na Início, as sugestões ficam só neles.
      Dá para mudar quando quiser em Ajustes.
    </p>

    <button
      v-if="config.filtros.streamingSelecionados?.length"
      class="interruptor"
      role="switch"
      :aria-checked="config.filtros.streamingAtivo"
      @click="alternarFiltro"
    >
      <span>Filtrar pelos meus streamings</span>
      <span class="trilho" :class="{ ligado: config.filtros.streamingAtivo }"><span class="bolinha" /></span>
    </button>

    <input v-model="busca" class="busca" type="search" placeholder="Buscar serviço…" aria-label="Buscar serviço" />

    <div v-if="carregando" class="grade">
      <div v-for="n in 12" :key="n" class="item esqueleto" />
    </div>
    <p v-else-if="!provedores.length" class="vazio">Não deu para carregar a lista agora. Feche e tente de novo.</p>
    <p v-else-if="!visiveis.length" class="vazio">Nenhum serviço com esse nome.</p>
    <div v-else class="grade">
      <button
        v-for="p in visiveis"
        :key="p.id"
        class="item"
        :class="{ marcado: selecionados.has(p.id) }"
        :aria-pressed="selecionados.has(p.id)"
        @click="alternar(p.id)"
      >
        <img :src="imagem(p.logo, 'p')" :alt="p.nome" loading="lazy" />
        <span class="nome">{{ p.nome }}</span>
        <span v-if="p.extra" class="extra">{{ p.extra }}</span>
        <span class="check" aria-hidden="true">✓</span>
      </button>
    </div>

    <div class="rodape">
      <button v-if="boasVindas && !selecionados.size" class="limpar" @click="emit('fechar')">Agora não</button>
      <button v-else-if="selecionados.size" class="limpar" @click="selecionados = new Set()">Limpar</button>
      <button class="btn primary radius-md medium aplicar" :disabled="!mudou" @click="aplicar">
        {{
          selecionados.size
            ? `Aplicar ${selecionados.size} streaming${selecionados.size > 1 ? 's' : ''}`
            : mudou
              ? 'Mostrar tudo'
              : 'Aplicar'
        }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo {
  font-family: var(--display);
font-size: 24px;
margin: 8px 0 8px;
  text-align: center;
}
.desc {
margin: 0 auto 16px;
  max-width: 38ch;
  text-align: center;
font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.interruptor {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
gap: 16px;
margin-bottom: 16px;
padding: 16px 16px;
  border: 0;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.05);
  color: var(--cream);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.trilho {
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.18);
  transition: background 0.2s;
  flex: 0 0 auto;
}
.trilho.ligado {
  background: var(--gold);
}
.bolinha {
  position: absolute;
top: 4px;
left: 4px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.2s;
}
.trilho.ligado .bolinha {
  transform: translateX(18px);
}
.busca {
  width: 100%;
margin-bottom: 16px;
padding: 8px 16px;
border-radius: 8px;
  border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04);
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
}
.busca:focus {
  border-color: var(--gold);
}
.grade {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
gap: 8px;
}
@media (min-width: 420px) {
  .grade {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
gap: 8px;
  min-height: 98px;
padding: 16px 8px 8px;
border-radius: 16px;
  border: 1.5px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
  color: var(--cream);
  font-family: var(--ui);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.15s;
}
.item:active {
  transform: scale(0.96);
}
.item.marcado {
  border-color: var(--gold);
  background: rgba(232, 184, 75, 0.1);
}
.item img {
  width: 44px;
  height: 44px;
border-radius: 8px;
  object-fit: cover;
}
.item.esqueleto {
  border: 0;
  cursor: default;
}
.nome {
font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.extra {
font-size: 12px;
  line-height: 1.2;
  color: var(--muted);
  text-align: center;
}
.check {
  position: absolute;
top: 8px;
right: 8px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--gold);
  color: #231803;
font-size: 12px;
  font-weight: 900;
  opacity: 0;
  transform: scale(0.6);
  transition: opacity 0.15s, transform 0.15s;
}
.item.marcado .check {
  opacity: 1;
  transform: none;
}
.vazio {
  text-align: center;
  color: var(--muted);
font-size: 12px;
padding: 16px 0;
}
/* barra de ação sempre visível no fim da folha */
.rodape {
  position: sticky;
bottom: calc(-32px - env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
gap: 16px;
margin: 16px -24px calc(-32px - env(safe-area-inset-bottom));
padding: 16px 24px calc(16px + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(20, 16, 10, 0), var(--ink) 30%);
}
.aplicar {
  flex: 1;
  text-align: center;
}
.aplicar:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.limpar {
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
</style>
