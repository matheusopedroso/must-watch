<script setup>
/*
 * Aba "Assistidos" da tela de Listas: estatísticas, filtro e histórico do que foi visto.
 * (Antes era a tela /assistidos; o endereço antigo redireciona para cá.)
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ref, computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ItemMidia from '@/components/ItemMidia.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { tempoRelativo } from '@/utils/midia'

const historico = useHistoricoStore()
const ui = useUiStore()
const acompanhamento = useAcompanhamentoStore()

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

const anoAtual = new Date().getFullYear()
const estrelas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n)

function remover(item) {
  historico.desmarcar(item.chave)
  // "Desfazer" marca de novo como visto (mesma forma: hoje ou antes, com a nota)
  ui.avisar(`“${item.titulo}” saiu do histórico`, {
    icone: 'remover',
    desfazer: () => historico.marcar(item, item.visto, item.notaUsuario ?? null, item.origem || 'manual'),
  })
}
</script>

<template>
  <template v-if="historico.total">
    <div class="estatisticas">
      <div v-for="e in estatisticas" :key="e.rotulo" class="estatistica">
        <div class="valor" :class="{ pequeno: e.pequeno }">{{ e.valor }}</div>
        <div class="rotulo">{{ e.rotulo }}</div>
      </div>
    </div>
    <RouterLink class="atalho-retro d-flex align-center justify-center gap-sx" :to="{ name: 'retrospectiva' }">
      ✦ Sua retrospectiva de {{ anoAtual }} <span aria-hidden="true">→</span>
    </RouterLink>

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

    <TransitionGroup v-if="itensVisiveis.length" name="lista-item" tag="div" class="lista-itens">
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
        <template v-if="item.tipo === 'serie' && acompanhamento.estaPausada(item.chave)">
          <span class="meta-separador" aria-hidden="true">•</span>
          <span class="pausada">pausada</span>
        </template>
        <span v-if="item.notaUsuario" class="meta-separador" aria-hidden="true">•</span>
        <span v-if="item.notaUsuario" class="minha-nota">{{ estrelas(item.notaUsuario) }}</span>
      </ItemMidia>
    </TransitionGroup>

    <BotaoCarregarMais
      v-if="itensVisiveis.length > quantidadeVisivel"
      :restantes="Math.min(POR_PAGINA, itensVisiveis.length - quantidadeVisivel)"
      @carregar="quantidadeVisivel += POR_PAGINA"
    />

    <EstadoVazio
      v-if="!itensVisiveis.length"
      class="estado-filtro-vazio"
      :emoji="vazioDoFiltro.emoji"
      :titulo="vazioDoFiltro.titulo"
      :texto="vazioDoFiltro.texto" />
  </template>

  <EstadoVazio
    v-else
    emoji="🎞️"
    titulo="Nada por aqui"
    texto="Abra um filme ou série e toque em “Assistido” para ele aparecer nesta lista.">
    <RouterLink to="/busca" class="btn primary radius-md small ir-busca">Buscar títulos</RouterLink>
  </EstadoVazio>
</template>

<style scoped>
.estatisticas {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
gap: 8px;
padding: 0 16px;
  max-width: 620px;
margin: 0 auto 24px;
}
@media (min-width: 720px) {
  .estatisticas {
    grid-template-columns: repeat(4, 1fr);
  }
}
.atalho-retro {
  width: fit-content;
  margin: -8px auto 24px;
  color: var(--gold);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-decoration: none;
  text-transform: uppercase;
}
.atalho-retro:hover { text-decoration: underline; }
.estatistica {
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
border-radius: 16px;
padding: 16px 8px;
  text-align: center;
  animation: subir 0.35s ease both;
}
.valor {
  font-family: var(--display);
  font-weight: 700;
font-size: 24px;
  color: var(--gold);
  line-height: 1.15;
margin-bottom: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.valor.pequeno {
font-size: 16px;
  line-height: 1.9;
  text-transform: capitalize;
}
.rotulo {
font-size: 12px;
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
.pausada { color: var(--muted); font-style: italic; }
.pelo-app {
  color: var(--gold);
  font-weight: 600;
}
.antes {
  color: var(--teal);
}
.meta-separador {
  display: inline-block;
margin: 0 8px;
  color: var(--muted);
  font-weight: 700;
}
.minha-nota {
  display: inline-block;
font-size: 12px;
  color: var(--gold);
margin-top: 4px;
  letter-spacing: 0.02em;
}
/* ação principal do estado vazio: dourada, centralizada (o .btn é bloco) */
.ir-busca {
  margin: 16px auto 0;
}
.estado-filtro-vazio {
padding-top: 32px;
}
</style>
