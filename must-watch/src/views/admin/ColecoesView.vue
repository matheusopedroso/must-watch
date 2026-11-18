<script setup>
/*
 * Admin → Coleções: as franquias e coleções temáticas do Must Watch (utils/colecoes.js), na ordem
 * da faixa "Coleções" da Início. Aqui: a ordem, quem vai na faixa, tirar do ar e pôr uma franquia
 * do TMDB (a página automática, /franquia/:id) sem montar nada.
 * A coleção montada nasce numa lista sua: ⋮ da lista → "Coleção do Must Watch".
 * A ordem muda arrastando pela alça (ou com as setas ↑ ↓ nela: composables/useReordenar.js).
 * 1 leitura ao abrir (o catálogo); cada mudança, 1 gravação.
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import Interruptor from '@/components/Interruptor.vue'
import { useColecoesAdmin } from '@/composables/useColecoesAdmin'
import { useReordenar } from '@/composables/useReordenar'
import { imagem } from '@/services/tmdb/imagens'
import { infoDaColecao, rotaDaColecao } from '@/utils/colecoes'

const col = useColecoesAdmin()
onMounted(() => col.carregar())
const listaColecoes = ref(null)
const ordem = useReordenar(listaColecoes, (de, para) => col.mover(de, para))

/* franquias do TMDB pelo nome */
const busca = ref('')
const resultados = ref([])
const buscando = ref(false)
const buscou = ref(false)
async function buscar() {
  const texto = busca.value.trim()
  if (texto.length < 2) return
  buscando.value = true
  try {
    const { buscarFranquias } = await import('@/services/tmdb/busca')
    resultados.value = await buscarFranquias(texto)
  } catch {
    resultados.value = []
  } finally {
    buscando.value = false
    buscou.value = true
  }
}
const jaTem = (r) => Boolean(col.catalogo.value[`tmdb-${r.id}`])
</script>

<template>
  <div class="lote">
    <section class="cartao d-grid gap-sx" aria-labelledby="colecoes-titulo">
      <h2 id="colecoes-titulo" class="m-0">Coleções no ar</h2>
      <p class="texto">
        A ordem daqui é a da faixa "Coleções" da Início. Para montar uma coleção (franquia com séries ou
        uma temática), organize uma lista sua e use ⋮ → "Coleção do Must Watch".
      </p>

      <Carregando v-if="col.carregando.value" texto="Carregando…" />
      <EstadoVazio v-else-if="!col.emOrdem.value.length" compacto texto="Nenhuma coleção ainda." />
      <ul v-else ref="listaColecoes" class="lista-limpa d-grid m-0">
        <li v-for="(e, i) in col.emOrdem.value" :key="e.slug" class="item d-flex align-center gap-sx p-bl-sx">
          <button
            class="botao-icone alca-arrastar"
            type="button"
            :disabled="Boolean(col.ocupado.value)"
            :aria-label="`Mudar a ordem de ${e.nome}: arraste, ou use as setas para cima e para baixo`"
            title="Arraste para mudar a ordem"
            @pointerdown="ordem.arrastar($event, i)"
            @keydown="ordem.teclado($event, i)"
          ><IconeApp nome="arrastar" /></button>
          <img v-if="e.fundo" class="cena radius-sx" :src="imagem(e.fundo, 'c')" alt="" loading="lazy" />
          <span v-else class="cena radius-sx" aria-hidden="true" />
          <span class="dados d-grid">
            <RouterLink class="nome" :to="rotaDaColecao(e)">{{ e.nome }}</RouterLink>
            <small>{{ infoDaColecao(e) }}{{ e.tmdb ? ' · automática (TMDB)' : '' }}</small>
          </span>
          <span class="d-flex align-center gap-sx">
            <Interruptor
              :model-value="Boolean(e.inicio)"
              :rotulo="`${e.nome} na faixa da Início`"
              :disabled="col.ocupado.value === e.slug"
              @update:model-value="col.alternarInicio(e)"
            />
            <button class="botao-icone perigo" type="button" :disabled="col.ocupado.value === e.slug" :aria-label="`Tirar ${e.nome} do ar`" @click="col.tirar(e)">
              <IconeApp nome="excluir" />
            </button>
          </span>
        </li>
      </ul>
    </section>

    <section class="cartao d-grid gap-sx" aria-labelledby="colecoes-tmdb">
      <h2 id="colecoes-tmdb" class="m-0">Franquia do TMDB</h2>
      <p class="texto">
        As franquias que o TMDB já tem (só filmes) ganham a página automática. Adicione aqui para ela entrar na faixa.
      </p>
      <form class="d-flex gap-sx" @submit.prevent="buscar">
        <input v-model="busca" class="campo compacto" type="search" placeholder="Harry Potter, Hellraiser…" aria-label="Buscar franquia no TMDB" />
        <button class="btn-secundario" type="submit" :disabled="buscando">{{ buscando ? 'Buscando…' : 'Buscar' }}</button>
      </form>
      <EstadoVazio v-if="buscou && !buscando && !resultados.length" compacto texto="Nenhuma franquia com esse nome." />
      <ul v-if="resultados.length" class="lista-limpa d-grid m-0">
        <li v-for="r in resultados" :key="r.id" class="item d-flex align-center gap-sx p-bl-sx">
          <img v-if="r.fundo" class="cena radius-sx" :src="imagem(r.fundo, 'c')" alt="" loading="lazy" />
          <span v-else class="cena radius-sx" aria-hidden="true" />
          <span class="dados d-grid">
            <RouterLink class="nome" :to="{ name: 'franquia', params: { id: r.id } }">{{ r.nome }}</RouterLink>
          </span>
          <button class="btn-secundario" type="button" :disabled="jaTem(r) || col.ocupado.value === `tmdb-${r.id}`" @click="col.adicionarFranquia(r)">
            {{ jaTem(r) ? 'Já está' : 'Adicionar' }}
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.item + .item { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.cena { width: 96px; aspect-ratio: 16 / 9; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.dados { flex: 1; min-width: 0; font-size: 0.8125rem; }
.dados small { color: var(--muted); font-size: 0.75rem; }
.nome { overflow: hidden; color: var(--cream); font-weight: 700; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
.nome:hover, .nome:focus-visible { color: var(--gold); }
form .campo { flex: 1; }
@media (max-width: 560px) {
  .item { flex-wrap: wrap; }
  .cena { width: 72px; }
}
</style>
