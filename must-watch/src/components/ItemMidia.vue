<script>
/* cache compartilhado por todas as linhas: cada título é buscado no TMDB uma vez só */
import { resumoSerie as resumoSerieCache } from '@/services/tmdb/series'
import { tmdb as tmdbCache } from '@/services/tmdb/cliente'
const postersCache = new Map()
function posterDoTmdb(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!postersCache.has(chave)) {
    const busca = (tipo === 'serie'
      ? resumoSerieCache(id).then((s) => s?.poster_path || null)
      : tmdbCache(`movie/${id}`).then((d) => d?.poster_path || null)
    ).catch(() => {
      postersCache.delete(chave) // falhou: deixa tentar de novo depois
      return null
    })
    postersCache.set(chave, busca)
  }
  return postersCache.get(chave)
}
</script>

<script setup>
/* Linha de uma lista (Listas, Quero ver, Assistidos): pôster pequeno, título e informações */
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import BotaoVisto from './BotaoVisto.vue'
import MarcaDublagem from './MarcaDublagem.vue'
import { useMarcaDublagemAdmin } from '@/composables/useObrasDubladas'
import { imagem } from '@/services/tmdb/imagens'
import { midiaDeEntrada } from '@/utils/midia'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  item: { type: Object, required: true }, // entrada salva (formato de entradaDe)
  removivel: { type: Boolean, default: true },
  mostrarVisto: { type: Boolean, default: true }, // em Assistidos não faz sentido (todos já são vistos)
})
const emit = defineEmits(['remover', 'poster'])
const ui = useUiStore()

/*
  Itens sem pôster (ex.: importados do Trakt) buscam a imagem no TMDB só quando
  a linha aparece na tela — assim a lista não dispara dezenas de buscas de uma vez.
  A tela pode guardar o pôster encontrado ouvindo o evento "poster".
*/
const linha = ref(null)
const posterBuscado = ref(null)
const poster = computed(() => props.item.poster || posterBuscado.value)
let buscou = false

const { stop } = useIntersectionObserver(
  linha,
  ([entrada]) => {
    if (!entrada?.isIntersecting || buscou || props.item.poster || !props.item.id) return
    buscou = true
    stop()
    void buscarPoster()
  },
  { rootMargin: '200px' }, // começa um pouco antes de aparecer
)

async function buscarPoster() {
  const caminho = await posterDoTmdb(props.item.tipo, props.item.id).catch(() => null)
  if (!caminho) return
  posterBuscado.value = caminho
  emit('poster', caminho)
}

const midia = computed(() => ({ ...midiaDeEntrada(props.item), poster: poster.value }))
const marcaAdmin = useMarcaDublagemAdmin(midia) // admin: "D" quando o título tem dublagem cadastrada
const detalhes = computed(() =>
  [props.item.ano, props.item.tipo === 'serie' ? 'Série' : 'Filme', props.item.genero].filter(
    Boolean,
  ),
)
</script>

<template>
  <article ref="linha" v-pre-carregar="midia" class="item lista-longa-item" style="--altura-estimada: 112px" @click="ui.abrirDetalhes(midia)">
    <img v-surgir v-if="poster" :src="imagem(poster, 'm')" alt="" loading="lazy" />
    <div v-else class="sem-poster"></div>

    <div class="info">
      <h3>{{ item.titulo }}</h3>
      <div class="sub">
        <span v-for="d in detalhes" :key="d">{{ d }}</span>
        <span v-if="item.nota" class="nota">★ {{ item.nota }}</span>
      </div>
      <!-- cada tela escolhe o que mostra aqui (quando foi adicionado, nota pessoal...) -->
      <div class="extra"><slot /></div>
    </div>

    <div v-if="mostrarVisto || removivel || marcaAdmin" class="lado">
      <MarcaDublagem v-if="marcaAdmin" />
      <BotaoVisto v-if="mostrarVisto" :midia="midia" />
      <button
        v-if="removivel"
        class="remover"
        aria-label="Remover"
        title="Remover"
        @click.stop="emit('remover')"
      >
        ×
      </button>
    </div>
  </article>
</template>

<style scoped>
.item {
  display: flex;
gap: 16px;
  align-items: center;
padding: 8px;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.06);
  cursor: pointer;
  animation: subir 0.3s ease both;
  transition: background 0.15s,
    border-color 0.15s;
}
.item:hover {
  background: rgba(244, 237, 224, 0.06);
  border-color: rgba(244, 237, 224, 0.14);
}
img,
.sem-poster {
  width: 52px;
  height: 78px;
  object-fit: cover;
border-radius: 4px;
  flex: 0 0 auto;
  background: var(--ink-2);
}
.info {
  flex: 1;
  min-width: 0;
}
h3 {
  font-family: var(--display);
  font-weight: 700;
font-size: 16px;
  line-height: 1.2;
margin: 0 0 4px;
}
.sub {
  display: flex;
  flex-wrap: wrap;
gap: 4px 8px;
font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
}
.nota {
  color: var(--gold);
  font-weight: 700;
}
.extra {
font-size: 12px;
  color: var(--teal);
margin-top: 4px;
}
.extra:empty {
  display: none;
}
.lado {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
gap: 8px;
}
.remover {
  flex: 0 0 auto;
  background: none;
  border: 0;
  color: var(--muted);
  cursor: pointer;
padding: 8px 8px;
font-size: 16px;
  line-height: 1;
border-radius: 8px;
}
.remover:hover {
  color: var(--cream);
  background: rgba(244, 237, 224, 0.06);
}
</style>
