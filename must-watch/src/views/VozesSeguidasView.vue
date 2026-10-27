<script setup>
/*
 * Perfil → Vozes que você segue (/vozes): os dubladores seguidos, no padrão das telas de conteúdo
 * (TopoPagina + BarraFiltros + grade de 6 por linha, como Perfil → Filmes / Séries), cada um no
 * retrato em pé das páginas de pessoa (pessoa/RetratoVoz.vue). Busca (quando a lista já não cabe de
 * uma olhada), "Ordenar" (A → Z ou seguidas por último), "Carregar mais" e o × de "Deixar de
 * seguir" no canto da foto (com desfazer). Tocar no retrato abre a página do dublador.
 * Antes ficava dentro de Perfil → Avisos; lá agora fica só um atalho (components/DubladoresSeguidos.vue).
 * Nada aqui consulta: os seguidos vêm do stores/acompanhamento.js; regras em utils/vozesSeguidas.js.
 */
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { rotaPessoa } from '@/utils/rotasPessoa'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useColunasGrade } from '@/composables/useColunasGrade'
import { ORDENS_VOZES, desdeQuando, ordenarSeguidas, resumoDoTeto } from '@/utils/vozesSeguidas'

const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const plano = usePlano()
const router = useRouter()

const ordem = ref('nome')
const ordensAbertas = ref(false)
const infoOrdem = computed(() => ORDENS_VOZES.find((o) => o.id === ordem.value) || ORDENS_VOZES[0])
const opcoesDeOrdem = computed(() => ORDENS_VOZES.map((o) => ({ id: o.id, rotulo: o.rotulo, icone: o.icone, ativa: o.id === ordem.value })))

const todas = computed(() => ordenarSeguidas(acompanhamento.listaDubladoresSeguidos(), ordem.value))
const lista = useListaPesquisavel(todas, { textoDe: (d) => [d.nome], porPagina: 48 })
const resumo = computed(() => resumoDoTeto(todas.value.length, plano.limite('dubladores'), plano.plano.value))
// a busca só aparece quando a lista já não cabe de uma olhada
const comBusca = computed(() => todas.value.length > 12)

// 6 por linha no computador, como as outras grades (sempre no Padrão)
const { estilo } = useColunasGrade({ densidadeFixa: () => 'padrao' })

function abrir(d) {
  const rota = rotaPessoa(d.id)
  if (rota) router.push(rota)
}
function deixar(d) {
  acompanhamento.alternarSeguirDublador(d)
  ui.avisar(`Deixou de seguir ${d.nome}`, { desfazer: () => acompanhamento.alternarSeguirDublador(d) })
}
</script>

<template>
  <TopoPagina titulo="Vozes que você segue" :resumo="todas.length ? resumo : ''" descricao="Quando entra título novo com a voz de quem você segue, ele aparece nos seus avisos.">
    <template #voltar><BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" /></template>
  </TopoPagina>

  <template v-if="todas.length">
    <BarraFiltros>
      <BuscaLista v-if="comBusca" v-model="lista.busca.value" class="busca" :aproximado="lista.aproximado.value" placeholder="Buscar dublador" rotulo="Buscar nas vozes que você segue" />
      <template #direita>
        <BotaoOrdenar :atual="infoOrdem.rotulo" :ativo="ordem !== ORDENS_VOZES[0].id" @click="ordensAbertas = true" />
      </template>
    </BarraFiltros>

    <ul v-if="lista.visiveis.value.length" class="vozes grade-colunas m-0 p-0" :style="estilo">
      <li v-for="d in lista.visiveis.value" :key="d.id" class="voz">
        <RetratoVoz :nome="d.nome" :foto="d.foto || ''" :resumo="desdeQuando(d.em)" :title="`Ver a página de ${d.nome}`" @click="abrir(d)" />
        <!-- fora do retrato (que é um botão): botão dentro de botão não vale -->
        <button class="deixar flex-center radius-full" type="button" :aria-label="`Deixar de seguir ${d.nome}`" :title="`Deixar de seguir ${d.nome}`" @click="deixar(d)">
          <IconeApp nome="fechar" />
        </button>
      </li>
    </ul>
    <p v-else class="vazio-busca txt-color-muted">Nenhuma voz encontrada para essa busca.</p>

    <div v-if="lista.restantes.value" class="mais d-flex justify-center">
      <BotaoCarregarMais :restantes="lista.restantes.value" @carregar="lista.carregarMais()" />
    </div>

    <ModalAcoes :aberto="ordensAbertas" titulo="Ordenar" subtitulo="Vozes que você segue" :opcoes="opcoesDeOrdem" @escolher="ordem = $event" @fechar="ordensAbertas = false" />
  </template>

  <EstadoVazio
    v-else
    titulo="Você ainda não segue nenhuma voz"
    texto="Na página de um dublador, toque em &quot;Seguir&quot;: quando entrar título novo com a voz dele, aparece em Configurações → Notificações."
  >
    <RouterLink class="btn primary radius-md smaller" :to="{ name: 'dubladores' }">Encontrar dubladores</RouterLink>
  </EstadoVazio>
</template>

<style scoped>
/* a grade na largura do conteúdo (as colunas vêm da .grade-colunas) */
.vozes,
.vazio-busca,
.mais { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin-inline: auto; }
.vozes { list-style: none; }
.mais { margin-top: 24px; margin-bottom: 48px; }
.voz { position: relative; min-width: 0; }
/* o × no canto da foto, no vidro (aparece por cima de qualquer foto) */
.deixar {
  position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.16); background: rgba(var(--ink-rgb), 0.72); color: var(--cream);
  backdrop-filter: blur(8px); cursor: pointer; transition: background 0.15s, border-color 0.15s;
}
.deixar:hover { background: rgba(var(--ink-rgb), 0.9); border-color: rgba(var(--gold-rgb), 0.5); }
.deixar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.busca { width: min(320px, 100%); }
.busca :deep(.busca-lista) { margin: 0; }
.vazio-busca { padding-top: 32px; font-size: 13px; text-align: center; }
</style>
