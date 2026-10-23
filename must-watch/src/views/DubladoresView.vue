<script setup>
/*
 * Todos os dubladores cadastrados, com busca e "carregar mais" (mesmo molde de /estudios).
 * Desativados (homônimos, duplicados) não aparecem para o público.
 * Admin: vê os desativados com selo, filtra os sem TMDB (criados pela importação)
 * e, pelo menu de cada cartão, age sobre o dublador (composables/useAcoesDublador.js).
 * Regras e textos: utils/dubladores.js.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaPessoa } from '@/utils/rotasPessoa'
import { useContaStore } from '@/stores/conta'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useAcoesDublador } from '@/composables/useAcoesDublador'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { duplicadosDeNomeIgual, duplicadosParecidos } from '@/utils/dubladorParecido'
import {
  FILTROS_ADMIN, apareceNaLista, detalheDoDublador as detalhe, opcoesDoDublador, resumoDoDublador as resumo, resumoDoParecido,
} from '@/utils/dubladores'
import BotaoAtualizar from '@/components/BotaoAtualizar.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'

const router = useRouter()
const conta = useContaStore()
const dubladores = useDubladoresStore()
const pessoas = usePessoasStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const carregando = ref(false)
const filtro = ref('todos') // admin: todos | semTmdb | desativados | suspeitos | parecidos
// "Parecidos": cada um → o parecido com mais títulos; só calcula com o filtro aberto
const parecidos = computed(() => (ehAdmin.value && filtro.value === 'parecidos'
  ? duplicadosParecidos(dubladores.itens, (id) => pessoas.estaDesativada(id))
  : new Map()))

// nome e foto corrigidos à mão (pessoas/) ganham do índice
const nomeDe = (d) => pessoas.complementoDe(d.id)?.nome || d.nome
const fotoDe = (d) => pessoas.fotoFinal(d.id, d.foto)

const lista = computed(() => dubladores.ordenados)
const listaDubladores = useListaPesquisavel(lista, {
  textoDe: (d) => [nomeDe(d), ...d.titulos, ...d.estudios],
  filtro: (d) => apareceNaLista({
    ehAdmin: ehAdmin.value, filtro: filtro.value, desativado: pessoas.estaDesativada(d.id), semTmdb: ehIdLocal(d.id),
    suspeito: filtro.value === 'suspeitos' && naoEhNomeDePessoa(d.nome),
    parecido: parecidos.value.has(d.id),
  }),
  porPagina: 24,
})
watch(filtro, () => listaDubladores.voltarAoInicio())

// complemento (nome/foto) só de quem está na tela
watch(
  () => listaDubladores.visiveis.value.map((d) => d.id),
  (ids) => { if (ids.length) pessoas.carregarVarios(ids) },
  { immediate: true },
)

async function carregar(forcar = false) {
  carregando.value = true
  try {
    // os homônimos desativados: sem eles a lista mostra só um pouco a mais — não derruba a tela
    await Promise.all([dubladores.carregar(forcar), pessoas.carregarDesativadas().catch(() => null)])
  } finally {
    carregando.value = false
  }
}
onMounted(() => carregar())

const abrir = (d) => irPara(router, rotaPessoa(d?.id))

/* Admin: "⋮" de cada cartão abre a folha de ações */
const dubladorMenu = ref(null)
const opcoesMenu = computed(() => {
  const d = dubladorMenu.value
  return opcoesDoDublador(d, {
    semTmdb: Boolean(d) && ehIdLocal(d.id),
    temBiografia: Boolean(d && pessoas.complementoDe(d.id)?.biografia),
    juntarCom: d ? parecidos.value.get(d.id) || null : null,
  })
})
const { escolher: agir, juntarVarios, completando, sincronizando, marcando, excluindo, juntando, juntandoVarios } = useAcoesDublador({ nomeDe, alvoDe: (d) => parecidos.value.get(d.id) })
// "Juntar os de nome igual": só os pares seguros (mesmo nome); os de 1 letra seguem um a um
const seguros = computed(() => (filtro.value === 'parecidos' ? duplicadosDeNomeIgual(dubladores.itens, parecidos.value) : []))
const escolher = (acao) => agir(acao, dubladorMenu.value)
</script>

<template>
  <CabecalhoTela titulo="Dubladores" subtitulo="vozes da dublagem brasileira" />

  <div class="dubladores">
    <div class="topo">
      <BuscaLista v-model="listaDubladores.busca.value" :aproximado="listaDubladores.aproximado.value" placeholder="Buscar dublador, título ou estúdio" rotulo="Buscar dubladores" />
      <div class="filtros">
        <template v-if="ehAdmin">
          <button
            v-for="f in FILTROS_ADMIN"
            :key="f.id"
            class="chip"
            :class="{ ativo: filtro === f.id }"
            type="button"
            @click="filtro = f.id"
          >
            {{ f.rotulo }}
          </button>
        </template>
        <BotaoAtualizar v-if="conta.acesso" :carregando="carregando" @atualizar="carregar(true)" />
      </div>
    </div>

    <div v-if="ehAdmin && filtro === 'parecidos' && (seguros.length || juntandoVarios)" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <button class="btn primary radius-md smaller" type="button" :disabled="Boolean(juntandoVarios)" @click="juntarVarios(seguros)">
        {{ juntandoVarios ? `Juntando… faltam ${juntandoVarios}` : `Juntar os de nome igual (${seguros.length})` }}
      </button>
      <small class="txt-color-muted">Os de uma letra de diferença ficam para conferir um a um, pelo "⋮".</small>
    </div>

    <p class="contagem">
      {{ listaDubladores.filtrados.value.length }} {{ listaDubladores.filtrados.value.length === 1 ? 'dublador' : 'dubladores' }}
    </p>

    <!-- primeira carga: esqueleto no formato dos cartões -->
    <div v-if="carregando && !lista.length" class="grade" aria-busy="true">
      <div v-for="n in 12" :key="n" class="esqueleto cartao-esqueleto"></div>
    </div>

    <div v-else-if="listaDubladores.visiveis.value.length" class="grade">
      <div v-for="d in listaDubladores.visiveis.value" :key="d.id" class="item">
        <CartaoVoz
          :nome="nomeDe(d)"
          :foto="fotoDe(d)"
          :detalhe="detalhe(d)"
          :resumo="filtro === 'parecidos' ? resumoDoParecido(parecidos.get(d.id)) : resumo(d)"
          :selo="ehAdmin && pessoas.estaDesativada(d.id) ? 'Desativado' : ''"
          :title="`Ver a página de ${nomeDe(d)}`"
          @click="abrir(d)"
        />
        <BotaoMaisAcoes
          v-if="ehAdmin"
          :ocupado="excluindo === d.id || sincronizando === d.id || marcando === d.id || completando === d.id || juntando === d.id"
          :rotulo="`Opções de ${nomeDe(d)}`"
          @click="dubladorMenu = d"
        />
      </div>
    </div>

    <p v-else class="vazio">
      {{ lista.length ? 'Nenhum dublador encontrado para essa busca.' : 'Nenhum dublador cadastrado ainda.' }}
    </p>

    <ModalAcoes
      :aberto="Boolean(dubladorMenu)"
      :titulo="dubladorMenu ? nomeDe(dubladorMenu) : ''"
      :subtitulo="dubladorMenu ? resumo(dubladorMenu) : ''"
      :opcoes="opcoesMenu"
      @escolher="escolher"
      @fechar="dubladorMenu = null"
    />

    <BotaoCarregarMais
      v-if="listaDubladores.restantes.value > 0"
      :restantes="listaDubladores.restantes.value"
      @carregar="listaDubladores.carregarMais()"
    />
  </div>
</template>

<style scoped>
.dubladores {
  width: min(1040px, calc(100% - 32px));
  margin: 0 auto 48px;
}
/* minmax(0, 1fr): a coluna não cresce até a largura natural da busca (estourava em 320 px) */
.topo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.topo :deep(.busca-lista) {
  margin: 0;
}
.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.contagem {
  margin: 16px 4px 8px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
/* 2 por linha; 1 no celular */
.grade {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 640px) {
  .grade {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* cartão + menu de ações (admin) lado a lado */
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  animation: subir 0.25s ease both;
}
.item > :first-child {
  flex: 1;
}
.cartao-esqueleto {
  height: 70px;
  border-radius: 14px;
}
.vazio {
  color: var(--muted);
  text-align: center;
}
</style>
