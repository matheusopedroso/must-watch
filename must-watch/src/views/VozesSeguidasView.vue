<script setup>
/*
 * Perfil → Vozes que você segue (/vozes): a lista inteira dos dubladores seguidos, com busca,
 * ordem (A–Z ou seguidas por último), "Carregar mais" e "Deixar de seguir" (com desfazer).
 * Antes ficava dentro de Perfil → Avisos, que crescia sem fim com muita gente seguida; lá agora
 * fica só um atalho (components/DubladoresSeguidos.vue). Seguir é na página do dublador.
 * Nada aqui consulta: os seguidos vêm do stores/acompanhamento.js; regras em utils/vozesSeguidas.js.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rotaPessoa } from '@/utils/rotasPessoa'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { ORDENS_VOZES, desdeQuando, ordenarSeguidas, resumoDoTeto } from '@/utils/vozesSeguidas'

const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const plano = usePlano()

const ordem = ref('nome')
const todas = computed(() => ordenarSeguidas(acompanhamento.listaDubladoresSeguidos(), ordem.value))
const lista = useListaPesquisavel(todas, { textoDe: (d) => [d.nome], porPagina: 30 })
const resumo = computed(() => resumoDoTeto(todas.value.length, plano.limite('dubladores'), plano.plano.value))
// a busca só aparece quando a lista já não cabe de uma olhada
const comBusca = computed(() => todas.value.length > 8)

function deixar(d) {
  acompanhamento.alternarSeguirDublador(d)
  ui.avisar(`Deixou de seguir ${d.nome}`, { desfazer: () => acompanhamento.alternarSeguirDublador(d) })
}
</script>

<template>
  <div class="vozes-pagina">
    <div class="vozes-voltar">
      <BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" />
    </div>
    <CabecalhoTela titulo="Vozes que você segue" subtitulo="título novo com a voz delas vira aviso" />

    <div class="vozes d-grid gap-default">
      <template v-if="todas.length">
        <div class="vozes-topo d-flex align-center justify-between flex-wrap gap-sx">
          <p class="resumo">{{ resumo }}</p>
          <div class="d-flex gap-sx" role="group" aria-label="Ordem">
            <button
              v-for="o in ORDENS_VOZES"
              :key="o.id"
              class="chip"
              :class="{ ativo: ordem === o.id }"
              :aria-pressed="ordem === o.id"
              type="button"
              @click="ordem = o.id"
            >{{ o.rotulo }}</button>
          </div>
        </div>

        <BuscaLista v-if="comBusca" v-model="lista.busca.value" :aproximado="lista.aproximado.value" placeholder="Buscar dublador" rotulo="Buscar nas vozes que você segue" />

        <ul v-if="lista.visiveis.value.length" class="lista d-grid gap-sx">
          <li v-for="d in lista.visiveis.value" :key="d.id" class="item radius-default d-flex align-center gap-default">
            <component :is="rotaPessoa(d.id) ? RouterLink : 'span'" class="quem d-flex align-center gap-default" :to="rotaPessoa(d.id)">
              <FotoPessoa :foto="d.foto" :alt="d.nome" :tamanho="48" />
              <span class="d-grid">
                <span class="nome">{{ d.nome }}</span>
                <small v-if="d.em" class="desde">{{ desdeQuando(d.em) }}</small>
              </span>
            </component>
            <!-- no celular vira só o "×" redondo: o texto inteiro espremia o nome -->
            <button class="btn contorno smaller deixar" type="button" :aria-label="`Deixar de seguir ${d.nome}`" :title="`Deixar de seguir ${d.nome}`" @click="deixar(d)">
              <IconeApp nome="fechar" class="deixar-icone" />
              <span class="deixar-texto">Deixar de seguir</span>
            </button>
          </li>
        </ul>
        <p v-else class="vazio-busca">Nenhuma voz encontrada para essa busca.</p>

        <BotaoCarregarMais v-if="lista.restantes.value" :restantes="lista.restantes.value" @carregar="lista.carregarMais()" />
      </template>

      <EstadoVazio
        v-else
        titulo="Você ainda não segue nenhuma voz"
        texto="Na página de um dublador, toque em &quot;Seguir&quot;: quando entrar título novo com a voz dele, aparece em Perfil → Avisos."
      >
        <RouterLink class="btn primary radius-md smaller" :to="{ name: 'dubladores' }">Encontrar dubladores</RouterLink>
      </EstadoVazio>
    </div>
  </div>
</template>

<style scoped>
.vozes-voltar,
.vozes { width: min(700px, calc(100% - 32px)); margin: 0 auto; }
.vozes-voltar { padding-top: 24px; }
.vozes-voltar + :deep(.cabecalho) { padding-top: 8px; }
.vozes { padding-bottom: 32px; grid-template-columns: minmax(0, 1fr); }
.resumo { margin: 0; color: var(--muted); font-family: var(--ui); font-size: 12px; }
.lista { margin: 0; padding: 0; list-style: none; }
.item {
  padding: 8px 8px 8px 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
}
.quem { flex: 1; min-width: 0; color: var(--cream); text-decoration: none; }
.quem > span { min-width: 0; }
.quem:hover .nome { color: var(--gold); }
.nome { overflow: hidden; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.desde { overflow: hidden; color: var(--muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.deixar { flex: 0 0 auto; }
.deixar-icone { display: none; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
@media (max-width: 560px) {
  .deixar { display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border-radius: 50%; }
  .deixar-icone { display: block; }
  .deixar-texto { display: none; }
}
.vazio-busca { margin: 0; color: var(--muted); font-size: 12px; text-align: center; }
</style>
