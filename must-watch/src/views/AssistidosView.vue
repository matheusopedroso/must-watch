<script setup>
import { ref, computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import ItemMidia from '@/components/ItemMidia.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { plural, tempoRelativo } from '@/utils/midia'

const historico = useHistoricoStore()
const ui = useUiStore()

const FILTROS = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
]
const filtro = ref('todos')

/* mostra de 6 em 6; o botão "Carregar mais" libera os próximos */
const POR_PAGINA = 6
const quantidadeVisivel = ref(POR_PAGINA)
watch(filtro, () => (quantidadeVisivel.value = POR_PAGINA)) // trocou o filtro: volta para os 6 primeiros

const itensVisiveis = computed(() =>
  filtro.value === 'todos'
    ? historico.itens
    : historico.itens.filter((i) => i.tipo === filtro.value),
)

const vazioDoFiltro = computed(() => {
  if (filtro.value === 'filme') {
    return {
      emoji: '🎬',
      titulo: 'Nenhum filme assistido',
      texto: 'Os filmes que você marcar como assistidos aparecerão aqui.',
    }
  }
  if (filtro.value === 'serie') {
    return {
      emoji: '📺',
      titulo: 'Nenhuma série assistida',
      texto: 'Ao marcar um episódio como visto, a série aparecerá aqui automaticamente.',
    }
  }
  return {
    emoji: '🎞️',
    titulo: 'Nada por aqui',
    texto: 'Abra um filme ou série e marque como assistido para ele aparecer nesta lista.',
  }
})
const subtitulo = computed(() => {
  if (!historico.total) return 'nada ainda'
  const pelaApp = historico.itens.filter((i) => i.visto === 'hoje').length
  return plural(historico.total, 'título', 'títulos') + (pelaApp ? ` · ${pelaApp} pelo app` : '')
})

const estatisticas = computed(() => [
  {
    valor: historico.total,
    rotulo: historico.total === 1 ? 'título assistido' : 'títulos assistidos',
  },
  { valor: historico.generoFavorito ?? '—', rotulo: 'gênero favorito', pequeno: true },
  { valor: historico.notaMedia ? `★ ${historico.notaMedia}` : '—', rotulo: 'nota média' },
  {
    valor: historico.sequencia,
    rotulo: historico.sequencia === 1 ? 'dia seguido' : 'dias seguidos',
  },
])

const estrelas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n)

function remover(item) {
  historico.desmarcar(item.chave)
  ui.avisar(`“${item.titulo}” saiu do histórico`)
}
</script>

<template>
  <CabecalhoTela titulo="Assistidos" :subtitulo="subtitulo" />

  <template v-if="historico.total">
    <div class="estatisticas">
      <div v-for="e in estatisticas" :key="e.rotulo" class="estatistica">
        <div class="valor" :class="{ pequeno: e.pequeno }">{{ e.valor }}</div>
        <div class="rotulo">{{ e.rotulo }}</div>
      </div>
    </div>

    <div class="filtros">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip"
        :class="{ ativo: filtro === f.id }"
        @click="filtro = f.id"
      >
        {{ f.rotulo }}
      </button>
    </div>

    <div v-if="itensVisiveis.length" class="itens">
      <ItemMidia
        v-for="item in itensVisiveis.slice(0, quantidadeVisivel)"
        :key="item.chave"
        :item="item"
        :mostrar-visto="false"
        @remover="remover(item)"
        @poster="historico.completarPoster(item.chave, $event)"
      >
        <span :class="item.visto === 'hoje' ? 'pelo-app' : 'antes'">
          {{
            item.visto === 'hoje'
              ? `assistido ${tempoRelativo(item.quando)}`
              : 'visto anteriormente'
          }}
        </span>
        <span
          v-if="item.tipo === 'serie' && historico.episodiosDaSerie(item.chave)"
          class="meta-separador"
          aria-hidden="true"
        >•</span>
        <span v-if="item.tipo === 'serie' && historico.episodiosDaSerie(item.chave)" class="progresso-serie">
          {{ historico.episodiosDaSerie(item.chave) }}
          {{ historico.episodiosDaSerie(item.chave) === 1 ? 'episódio visto' : 'episódios vistos' }}
        </span>
        <span v-if="item.notaUsuario" class="meta-separador" aria-hidden="true">•</span>
        <span v-if="item.notaUsuario" class="minha-nota">{{ estrelas(item.notaUsuario) }}</span>
      </ItemMidia>
    </div>

    <div v-if="itensVisiveis.length > quantidadeVisivel" class="carregar-mais-wrap">
      <button class="btn btn-contorno-claro carregar-mais" type="button" @click="quantidadeVisivel += POR_PAGINA">
        Carregar mais ({{ Math.min(POR_PAGINA, itensVisiveis.length - quantidadeVisivel) }})
      </button>
    </div>

    <div v-if="!itensVisiveis.length" class="estado estado-filtro-vazio">
      <div class="emoji">{{ vazioDoFiltro.emoji }}</div>
      <h2>{{ vazioDoFiltro.titulo }}</h2>
      <p>{{ vazioDoFiltro.texto }}</p>
    </div>
  </template>

  <div v-else class="estado">
    <div class="emoji">🎞️</div>
    <h2>Nada por aqui</h2>
    <p>
      Abra um filme ou série e toque em “Assisti hoje” ou “Já assisti antes” para ele aparecer nesta
      lista.
    </p>
    <RouterLink to="/busca" class="btn btn-contorno-claro ir-busca">Buscar títulos</RouterLink>
  </div>
</template>

<style scoped>
.estatisticas {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  padding: 0 16px;
  max-width: 620px;
  margin: 0 auto 22px;
}
@media (min-width: 720px) {
  .estatisticas {
    grid-template-columns: repeat(4, 1fr);
  }
}
.estatistica {
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 14px;
  padding: 16px 8px;
  text-align: center;
  animation: subir 0.35s ease both;
}
.valor {
  font-family: var(--display);
  font-weight: 700;
  font-size: 1.7rem;
  color: var(--gold);
  line-height: 1.15;
  margin-bottom: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.valor.pequeno {
  font-size: 1.05rem;
  line-height: 1.9;
  text-transform: capitalize;
}
.rotulo {
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.filtros {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}
.itens {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 620px;
  margin: 0 auto;
  padding: 0 16px;
}
.pelo-app {
  color: var(--gold);
  font-weight: 600;
}
.antes {
  color: var(--teal);
}
.meta-separador {
  display: inline-block;
  margin: 0 7px;
  color: var(--muted);
  font-weight: 700;
}
.minha-nota {
  display: inline-block;
  font-size: 12px;
  color: var(--gold);
  margin-top: 3px;
  letter-spacing: 0.02em;
}
.emoji {
  font-size: 40px;
  opacity: 0.5;
  margin-bottom: 12px;
}
.ir-busca {
  margin-top: 20px;
}
.estado-filtro-vazio {
  padding-top: 36px;
}
.carregar-mais-wrap {
  display: flex;
  justify-content: center;
  margin-top: 22px;
}
.carregar-mais {
  min-width: 170px;
}
</style>
