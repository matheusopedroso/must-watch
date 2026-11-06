<script setup>
/*
 * Os filtros das Sugestões da Início: tipo (Todos/Filmes/TV), streamings, o botão Filtros, o
 * momento ("decide por mim" de verdade: a pessoa diz o que quer e o sorteio segue) e os atalhos
 * de formato (TV) ou de gênero (filmes). Mudar qualquer um sorteia de novo, sem gastar sorteio
 * (composables/useSorteioDaInicio.js). Regras em utils/sugestoes.js.
 */
import { computed, defineAsyncComponent, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import BotaoStreamings from '@/components/BotaoStreamings.vue'
import { useSessaoStore, FILTROS_CONTEUDO, TV_SUBTIPOS_BR } from '@/stores/sessao'
import { CATALOGO_GENEROS } from '@/stores/config'
import { MOMENTOS } from '@/utils/inicio'
import { contarFiltros, generoAtivo, generosDoAtalho, generosRapidos, momentoAlternado, rotuloDoTipo } from '@/utils/sugestoes'

/*
 * O modal de Filtros é baixado no primeiro clique (pesava para todo mundo ao abrir o app). O
 * `v-if` pelo "jaAbriu" é o que garante isso — com o componente sempre na página, o import
 * aconteceria no mount — e ele não volta a false, senão a animação de fechar morreria junto.
 */
const ModalFiltros = defineAsyncComponent(() => import('@/components/ModalFiltros.vue'))
const jaAbriu = ref(false)
const aberto = ref(false)
function abrirFiltros() {
  jaAbriu.value = true
  aberto.value = true
}

const sessao = useSessaoStore()
const generos = generosRapidos(CATALOGO_GENEROS)
const escolhidos = computed(() => sessao.filtrosExtras.generos)
const filtrosAtivos = computed(() => contarFiltros(sessao.extrasAtivos, sessao.filtroRapido))

const escolherGenero = (id) => sessao.aplicarExtras({ ...sessao.filtrosExtras, generos: generosDoAtalho(id) })
const alternarMomento = (id) => { sessao.momento = momentoAlternado(sessao.momento, id) }
</script>

<template>
  <section class="controle d-flex align-center justify-between" aria-label="Filtros de descoberta">
    <nav v-indicador class="tipos d-flex" aria-label="Tipo de conteúdo">
      <button
        v-for="tipo in FILTROS_CONTEUDO"
        :key="tipo.id"
        class="tipo alvo-toque"
        :class="{ ativo: sessao.tipoConteudo === tipo.id }"
        :aria-pressed="sessao.tipoConteudo === tipo.id"
        @click="sessao.tipoConteudo = tipo.id"
      >
        {{ rotuloDoTipo(tipo.rotulo) }}
      </button>
    </nav>

    <div class="flex-center-y gap-sx">
      <BotaoStreamings />
      <button
        class="filtros"
        :class="{ ativo: filtrosAtivos }"
        :aria-label="filtrosAtivos ? `Filtros: ${filtrosAtivos} aplicados` : 'Filtros'"
        @click="abrirFiltros"
      >
        <IconeApp nome="filtro" />
        <span>Filtros</span>
        <b v-if="filtrosAtivos">{{ filtrosAtivos }}</b>
      </button>
    </div>
  </section>

  <nav class="subtipos-tv momentos" aria-label="Para que momento">
    <button
      v-for="m in MOMENTOS"
      :key="m.id"
      class="subtipo alvo-toque"
      :class="{ ativo: sessao.momento === m.id }"
      :aria-pressed="sessao.momento === m.id"
      :title="m.dica"
      @click="alternarMomento(m.id)"
    >
      {{ m.rotulo }}
    </button>
  </nav>

  <nav v-if="sessao.tipoConteudo === 'serie'" class="subtipos-tv" aria-label="Formato de TV">
    <button
      v-for="subtipo in TV_SUBTIPOS_BR"
      :key="subtipo.id"
      class="subtipo alvo-toque"
      :class="{ ativo: sessao.tvSubtipo === subtipo.id }"
      :aria-pressed="sessao.tvSubtipo === subtipo.id"
      @click="sessao.tvSubtipo = subtipo.id"
    >
      {{ subtipo.rotulo }}
    </button>
  </nav>

  <nav v-if="sessao.tipoConteudo === 'filme'" class="subtipos-filmes" aria-label="Gêneros de filmes">
    <button
      v-for="genero in [{ id: null, nome: 'Todos' }, ...generos]"
      :key="genero.id ?? 'todos'"
      class="subtipo alvo-toque"
      :class="{ ativo: generoAtivo(escolhidos, genero.id) }"
      :aria-pressed="generoAtivo(escolhidos, genero.id)"
      @click="escolherGenero(genero.id)"
    >
      {{ genero.nome }}
    </button>
    <button class="subtipo subtipo-mais alvo-toque" type="button" @click="abrirFiltros">
      Mais gêneros
    </button>
  </nav>

  <ModalFiltros v-if="jaAbriu" :aberto="aberto" @fechar="aberto = false" />
</template>

<style scoped>
.controle {
  flex-wrap: wrap;
  gap: 16px;
  margin: 0 0 16px;
  padding: 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  border-radius: var(--raio);
  background: rgba(var(--ink-2-rgb), 0.68);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.tipos {
  gap: 4px;
  --ind-raio: 8px; /* indicador deslizante com o mesmo canto das abas */
}
.tipo,
.filtros {
  border: 0;
  font-family: var(--ui);
  cursor: pointer;
}
.tipo {
  padding: 8px 16px;
  border-radius: var(--raio-sx);
  background: transparent;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.tipo.ativo {
  background: var(--selecao);
  color: var(--sobre-selecao);
}
.subtipos-tv,
.subtipos-filmes {
  display: flex;
  gap: 8px;
  width: 100%;
  /* 8px por dentro, em cima e embaixo: a faixa rola de lado e corta o que passa da borda —
     sem essa folga, a área de toque maior dos chips (alvo-toque) era cortada */
  margin: 0 0 24px;
  padding: 8px 0;
  overflow-x: auto;
  scrollbar-width: none;
}
/* momento logo acima dos gêneros/formatos: as duas linhas ficam juntas */
.momentos:has(+ .subtipos-tv, + .subtipos-filmes) { margin-bottom: 0; }
.subtipos-tv::-webkit-scrollbar,
.subtipos-filmes::-webkit-scrollbar { display: none; }
.subtipo {
  flex: 0 0 auto;
  padding: 8px 16px;
  border: 0;
  border-radius: var(--raio-sx);
  background: transparent;
  color: var(--muted);
  font: 700 0.75rem/1 var(--ui);
  cursor: pointer;
  white-space: nowrap;
}
.subtipo.ativo {
  background: rgba(var(--selecao-rgb), 0.12);
  color: var(--selecao);
}
.subtipo-mais {
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  color: var(--cream);
}
.subtipo-mais:hover {
  border-color: rgba(var(--gold-rgb), 0.5);
}
.filtros {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.025);
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
}
.filtros:hover,
.filtros.ativo {
  color: var(--cream);
  border-color: rgba(var(--selecao-rgb), 0.5);
}
.filtros svg {
  width: 18px;
  height: 18px;
  stroke-width: 1.8;
}
.filtros b {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 8px;
  border-radius: var(--raio-pilula);
  background: var(--gold);
  color: var(--sobre-destaque);
  font-size: 0.75rem;
}
@media (max-width: 600px) {
  /* celular: tipos e botões sempre na mesma linha, compactos (8 px, no padrão de 8) */
  .controle {
    flex-wrap: nowrap;
    gap: 8px;
  }
  .tipos { min-width: 0; }
  .tipo,
  .filtros { padding-inline: 8px; }
  .filtros span { display: none; }
}
</style>
