<script setup>
/*
 * Admin → Divulgação → Especiais: as páginas temáticas abertas (/especial/:slug, utils/especiais.js)
 * para divulgar — "Noite de terror dublado", "Natal na voz brasileira", "Rumo ao Oscar".
 * A lista (com o que está no ar e o tema de cada uma) e o editor (EditorEspecial.vue). Duplicar abre
 * uma cópia como especial novo, para montar um parecido (o Halloween do ano que vem). Com especiais
 * em mais de uma situação, os chips No ar | Agendados | Rascunhos filtram a lista (na URL: ?situacao=).
 * Custo ao abrir: 1 leitura por página especial + o índice do tema (para saber o mapa atual).
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import EditorEspecial from '@/components/admin/especiais/EditorEspecial.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import { useEspeciaisAdmin } from '@/composables/useEspeciaisAdmin'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useTemaStore } from '@/stores/tema'
import { useUiStore } from '@/stores/ui'
import { imagem } from '@/services/tmdb/imagens'
import { temaPorId } from '@/utils/temas'
import { SITUACOES, contarSituacoes, destaqueValendo, situacaoDoEspecial } from '@/utils/especiais'
import { dataNumerica, diaMesHora } from '@/utils/datas'
import { plural } from '@/utils/numeros'

const esp = useEspeciaisAdmin()
const tema = useTemaStore()
const ui = useUiStore()
onMounted(() => Promise.all([esp.carregar(), tema.carregar({ forcar: true })]))

/* o filtro por situação: só aparece com especiais em mais de uma */
const filtro = useAbaNaUrl({ validas: ['todos', ...SITUACOES.map((s) => s.id)], padrao: 'todos', parametro: 'situacao' })
const situacoes = computed(() => contarSituacoes(esp.lista.value))
const comFiltro = computed(() => situacoes.value.length > 1)
const opcoesFiltro = computed(() => [{ id: 'todos', rotulo: 'Todos', total: esp.lista.value.length }, ...situacoes.value])
const visiveis = computed(() => (comFiltro.value && filtro.value !== 'todos' ? esp.lista.value.filter((e) => situacaoDoEspecial(e) === filtro.value) : esp.lista.value))

const ligadoNaFaixa = (e) => tema.ajuste?.especiais?.[e.tema] === e.slug
const naInicio = (e) => destaqueValendo(tema.ajuste)?.slug === e.slug
const situacao = (e) => ({ rascunho: 'Rascunho', agendado: `Agendado: ${diaMesHora(e.publicarEm)}`, 'no-ar': 'No ar' })[situacaoDoEspecial(e)]
/* a linha de baixo de cada especial: as partes que ele tem, separadas por " · " (montada aqui, sem sobrar espaço) */
function infoDe(e) {
  const tema = temaPorId(e.tema)
  const pedidos = esp.pedidosDeAviso.value[e.slug]
  return [
    situacao(e),
    plural((e.secoes || []).length, 'seção', 'seções'),
    tema && `${tema.nome}${ligadoNaFaixa(e) ? ' (na faixa da Início)' : ''}`,
    naInicio(e) && 'em destaque na Início',
    pedidos && `${plural(pedidos, 'pediu', 'pediram')} o aviso`,
    e.atualizadoEm && dataNumerica(e.atualizadoEm),
  ].filter(Boolean).join(' · ')
}
const capaDe = (e) => e.fundo || (e.secoes || []).flatMap((s) => s.titulos || []).find((t) => t.fundo)?.fundo || null

async function apagar() {
  const slug = esp.original.value
  const ok = await ui.confirmar({ grupo: 'Especiais', titulo: 'Apagar este especial?', mensagem: 'A página sai do ar e o link deixa de abrir.', confirmar: 'Apagar', perigo: true })
  if (ok) await esp.apagar(slug)
}

function duplicar(especial) {
  esp.duplicar(especial)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="lote">
    <EditorEspecial
      v-if="esp.rascunho.value"
      :key="esp.vez.value"
      v-model:especial="esp.rascunho.value"
      :original="esp.original.value"
      :salvando="esp.salvando.value"
      :erros="esp.erros.value"
      @salvar="esp.salvar()"
      @fechar="esp.fechar()"
      @apagar="apagar"
      @duplicar="duplicar(esp.rascunho.value)"
    />

    <section v-else class="cartao d-grid gap-sx" aria-labelledby="especiais-titulo">
      <div class="d-flex flex-wrap align-center gap-sx">
        <h2 id="especiais-titulo" class="m-0">Páginas especiais</h2>
        <button class="btn-principal m-l-auto" type="button" @click="esp.abrir()">Novo especial</button>
      </div>
      <p class="texto">
        Páginas temáticas abertas a todos, com link para divulgar: texto de abertura, contagem regressiva, a chamada do
        bolão e seções de títulos (automáticas ou escolhidas à mão) e de dubladores. Com um tema, a faixa do tema na
        Início leva ao especial enquanto ele estiver valendo.
      </p>

      <Carregando v-if="esp.carregando.value" texto="Carregando…" />
      <EstadoVazio v-else-if="!esp.lista.value.length" compacto texto="Nenhum especial ainda." />
      <template v-else>
      <FiltroStatus v-if="comFiltro" v-model="filtro" class="flex-wrap" :opcoes="opcoesFiltro" rotulo="Filtrar por situação" />
      <EstadoVazio v-if="!visiveis.length" compacto texto="Nenhum especial nessa situação agora." />
      <ul v-else class="lista-limpa d-grid m-0">
        <li v-for="e in visiveis" :key="e.slug" class="item d-flex align-center gap-sx p-bl-sx">
          <img v-if="capaDe(e)" class="cena radius-sx" :src="imagem(capaDe(e), 'c')" alt="" loading="lazy" />
          <span v-else class="cena radius-sx" aria-hidden="true" />
          <span class="dados d-grid">
            <button class="nome p-0" type="button" @click="esp.abrir(e)">{{ e.titulo }}</button>
            <small>{{ infoDe(e) }}</small>
          </span>
          <RouterLink class="btn-secundario pequeno" :to="{ name: 'especial', params: { slug: e.slug } }" target="_blank">Abrir</RouterLink>
          <button class="btn-secundario pequeno" type="button" @click="esp.abrir(e)">Editar</button>
          <button class="botao-icone" type="button" :aria-label="`Duplicar ${e.titulo}`" title="Duplicar" @click="duplicar(e)"><IconeApp nome="copiar" /></button>
        </li>
      </ul>
      </template>
    </section>
  </div>
</template>

<style scoped>
.item + .item { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.cena { width: 96px; aspect-ratio: 16 / 9; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.dados { flex: 1; min-width: 0; font-size: 0.8125rem; }
.dados small { color: var(--muted); font-size: 0.75rem; }
.nome { overflow: hidden; border: 0; background: none; color: var(--cream); font: inherit; font-weight: 700; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.nome:hover, .nome:focus-visible { color: var(--gold); }
@media (max-width: 560px) {
  .item { flex-wrap: wrap; }
  .cena { width: 72px; }
}
</style>
