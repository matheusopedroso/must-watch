<script setup>
/*
 * Perfil → Filmes / Séries (/perfil/filmes, /perfil/series): tudo o que você tem de um tipo num
 * lugar só (utils/biblioteca.js) — o que viu ou está vendo, as séries pausadas e o Quero ver.
 *
 * No topo, "‹ Perfil", o título e as abas Filmes / Séries à direita. Embaixo, os chips de status
 * com bolinha (utils/statusTitulo.js; nas Séries, "Concluídas"), "Ordenar" à direita e a grade com
 * a faixa colorida do status e a SUA nota no selo. Os filtros ficam na URL (?status=em-dia); a
 * ordem vai com a conta (config.aparencia.ordemListas['perfil-series'], utils/ordenarLista.js).
 * A grade mostra de 48 em 48: com centenas de títulos, montar tudo de uma vez pesava.
 *
 * Tudo vem do que já está no aparelho; a única consulta é o resumo das séries com episódio
 * marcado (composables/useStatusDosTitulos.js) e o pôster de quem veio sem (usePostersQueFaltam).
 */
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import Abas from '@/components/Abas.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'
import { usePostersQueFaltam } from '@/composables/usePostersQueFaltam'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { BIBLIOTECAS, itensDaBiblioteca } from '@/utils/biblioteca'
import { IDS_STATUS, filtrarPorStatus, opcoesDeStatus } from '@/utils/statusTitulo'
import { ORDENS_BIBLIOTECA, comOrdemDaLista, infoDaOrdem, ordemAplicada, ordenarItens } from '@/utils/ordenarLista'
import { midiaDeEntrada, plural } from '@/utils/midia'

const props = defineProps({ tipo: { type: String, required: true } }) // 'filmes' | 'series'
const router = useRouter()
const historico = useHistoricoStore()
const listas = useListasStore()
const acompanhamento = useAcompanhamentoStore()
const config = useConfigStore()

const biblioteca = computed(() => BIBLIOTECAS[props.tipo] || BIBLIOTECAS.filmes)
const fontes = computed(() => ({ historico: historico.itens, pausadas: acompanhamento.listaPausadas(), queroVer: listas.queroVer }))
const doTipo = (tipo) => itensDaBiblioteca(fontes.value, tipo)
const itens = computed(() => doTipo(biblioteca.value.tipo))

/* as abas Filmes / Séries, com quantos tem em cada */
const ABAS = computed(() => Object.entries(BIBLIOTECAS).map(([id, b]) => ({ id, rotulo: b.titulo, total: doTipo(b.tipo).length })))
const aba = computed({
  get: () => props.tipo,
  set: (tipo) => { if (tipo !== props.tipo) router.replace({ name: 'biblioteca', params: { tipo } }) },
})

/* status */
const { statusDe, contagem } = useStatusDosTitulos(() => itens.value)
const status = useAbaNaUrl({ validas: ['todos', ...IDS_STATUS], padrao: 'todos', parametro: 'status' })
const opcoesStatus = computed(() => opcoesDeStatus(contagem.value, itens.value.length, status.value, biblioteca.value.rotulos))

/* ordem: por tela, vai com a conta */
const idOrdem = computed(() => `perfil-${props.tipo}`)
const ordem = computed(() => ordemAplicada(config.aparencia?.ordemListas?.[idOrdem.value], undefined, ORDENS_BIBLIOTECA))
const ordensAbertas = ref(false)
const opcoesDeOrdem = computed(() => ORDENS_BIBLIOTECA.map((o) => ({ id: o.id, rotulo: o.rotulo, ativa: o.id === ordem.value })))
const escolherOrdem = (id) => { config.aparencia = comOrdemDaLista(config.aparencia, idOrdem.value, id, ORDENS_BIBLIOTECA) }

const filtrados = computed(() => filtrarPorStatus(ordenarItens(itens.value, ordem.value, ORDENS_BIBLIOTECA), status.value, statusDe))

/* de 48 em 48; trocou tela, filtro ou ordem, volta ao começo */
const POR_PAGINA = 48
const quantidade = ref(POR_PAGINA)
watch([() => props.tipo, status, ordem], () => { quantidade.value = POR_PAGINA })
const pagina = computed(() => filtrados.value.slice(0, quantidade.value))
// o cartão quer a mídia "resumida" (com a nota do IMDb para o selo), mais a cena e a sua nota
const midias = computed(() => pagina.value.map((i) => ({ ...midiaDeEntrada(i), fundo: i.fundo ?? null, notaUsuario: i.notaUsuario ?? null })))

// importados sem pôster: busca os da página e guarda onde o título está
usePostersQueFaltam(() => pagina.value, (chave, poster) => {
  historico.completarPoster(chave, poster)
  acompanhamento.completarPosterPausada(chave, poster)
})

const resumo = computed(() => {
  const n = itens.value.length
  if (!n) return 'nada ainda'
  const vistos = contagem.value.assistidos
  return [plural(n, biblioteca.value.tipo === 'serie' ? 'série' : 'filme', biblioteca.value.tipo === 'serie' ? 'séries' : 'filmes'),
    vistos && `${vistos} ${biblioteca.value.tipo === 'serie' ? (vistos === 1 ? 'concluída' : 'concluídas') : (vistos === 1 ? 'assistido' : 'assistidos')}`]
    .filter(Boolean).join(' · ')
})
</script>

<template>
  <header class="topo-biblioteca d-grid align-end gap-default">
    <div class="d-grid gap-sx">
      <BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" />
      <h1 class="titulo m-0">{{ biblioteca.titulo }}</h1>
      <p class="resumo m-0">{{ resumo }}</p>
    </div>
    <Abas v-model="aba" :abas="ABAS" rotulo="Filmes e séries" direita />
  </header>

  <template v-if="itens.length">
    <BarraFiltros>
      <FiltroStatus v-model="status" :opcoes="opcoesStatus" />
      <template #direita>
        <BotaoOrdenar :atual="infoDaOrdem(ordem, ORDENS_BIBLIOTECA).rotulo" :ativo="ordem !== ORDENS_BIBLIOTECA[0].id" @click="ordensAbertas = true" />
      </template>
    </BarraFiltros>

    <GradeMidias v-if="midias.length" :midias="midias" :status-de="statusDe" minha-nota com-ocultos :min-colunas="4" />
    <div v-if="filtrados.length > quantidade" class="mais">
      <BotaoCarregarMais :restantes="Math.min(POR_PAGINA, filtrados.length - quantidade)" @carregar="quantidade += POR_PAGINA" />
    </div>
    <EstadoVazio v-if="!filtrados.length" class="vazio-filtro" emoji="🎞️" titulo="Nada neste status" texto="Troque o status para ver os outros." />

    <ModalAcoes :aberto="ordensAbertas" titulo="Ordenar" :subtitulo="biblioteca.titulo" :opcoes="opcoesDeOrdem" @escolher="escolherOrdem" @fechar="ordensAbertas = false" />
  </template>

  <EstadoVazio
    v-else
    :emoji="biblioteca.tipo === 'serie' ? '📺' : '🎬'"
    :titulo="biblioteca.tipo === 'serie' ? 'Nenhuma série ainda' : 'Nenhum filme ainda'"
    texto="Marque o que você assistiu ou toque no coração para guardar no Quero ver: aparece tudo aqui.">
    <RouterLink to="/busca" class="btn primary radius-md small ir-busca">Buscar títulos</RouterLink>
  </EstadoVazio>
</template>

<style scoped>
/* "‹ Perfil", título e resumo à esquerda, as abas à direita, na largura do conteúdo (como Listas) */
.topo-biblioteca {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 24px;
  padding-top: 24px;
  grid-template-columns: auto minmax(0, 1fr);
}
.titulo { font-family: var(--display); font-size: clamp(32px, 5vw, 56px); font-weight: 600; line-height: 1.05; }
.resumo { color: var(--muted); font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; }
.mais { margin-top: 24px; }
.vazio-filtro { padding-top: 32px; }
/* ação principal do estado vazio: dourada, centralizada (o .btn é bloco) */
.ir-busca { margin: 16px auto 0; }
@media (max-width: 760px) {
  .topo-biblioteca { grid-template-columns: minmax(0, 1fr); padding-top: 16px; }
  .topo-biblioteca :deep(.a-direita .abas-trilho) { justify-content: flex-start; }
}
</style>
