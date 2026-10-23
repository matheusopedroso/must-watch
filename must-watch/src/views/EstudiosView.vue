<script setup>
/*
 * Central dos estúdios: todos os estúdios cadastrados, com busca e "carregar mais".
 * A lista vem do cache da store (1 dia); "atualizar" força a leitura do Firestore.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaEstudio } from '@/utils/rotasPessoa'
import { useEstudiosStore } from '@/stores/estudios'
import { useContaStore } from '@/stores/conta'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoAtualizar from '@/components/BotaoAtualizar.vue'

const router = useRouter()
const estudios = useEstudiosStore()
const conta = useContaStore()
const carregando = ref(false)
const situacao = ref('todos')

const lista = computed(() => estudios.ordenados)
const temEncerrados = computed(() => lista.value.some((e) => e.situacao === 'encerrado'))
const listaEstudios = useListaPesquisavel(lista, {
  textoDe: (e) => [e.nome, e.localizacao, e.fundacao],
  filtro: (e) => situacao.value === 'todos' || e.situacao === situacao.value,
  porPagina: 24,
})
watch(situacao, () => listaEstudios.voltarAoInicio())

async function carregar(forcar = false) {
  carregando.value = true
  try {
    await estudios.carregar(forcar)
  } finally {
    carregando.value = false
  }
}
onMounted(() => carregar())

const inicial = (nome) => String(nome || '?').trim().charAt(0).toUpperCase()
const detalhe = (e) => [e.localizacao, e.fundacao && `desde ${e.fundacao}`].filter(Boolean).join(' · ')
const abrir = (e) => irPara(router, rotaEstudio(e?.id))
</script>

<template>
  <CabecalhoTela titulo="Estúdios" subtitulo="estúdios de dublagem" />

  <div class="estudios">
    <div class="topo">
      <BuscaLista v-model="listaEstudios.busca.value" :aproximado="listaEstudios.aproximado.value" placeholder="Buscar estúdio, cidade ou ano" rotulo="Buscar estúdios" />
      <div class="filtros">
        <template v-if="temEncerrados">
          <button class="chip" :class="{ ativo: situacao === 'todos' }" type="button" @click="situacao = 'todos'">Todos</button>
          <button class="chip" :class="{ ativo: situacao === 'ativo' }" type="button" @click="situacao = 'ativo'">Em atividade</button>
          <button class="chip" :class="{ ativo: situacao === 'encerrado' }" type="button" @click="situacao = 'encerrado'">Encerrados</button>
        </template>
        <!-- reler a lista inteira: só quem está no beta (no visitante, cada toque custaria a coleção toda) -->
        <BotaoAtualizar v-if="conta.acesso" :carregando="carregando" @atualizar="carregar(true)" />
      </div>
    </div>

    <p class="contagem">
      {{ listaEstudios.filtrados.value.length }} {{ listaEstudios.filtrados.value.length === 1 ? 'estúdio' : 'estúdios' }}
    </p>

    <!-- primeira carga: esqueleto no formato dos cartões -->
    <div v-if="carregando && !lista.length" class="grade" aria-busy="true">
      <div v-for="n in 12" :key="n" class="cartao cartao-esqueleto">
        <div class="esqueleto logo"></div>
        <div class="info">
          <div class="esqueleto esq-linha"></div>
          <div class="esqueleto esq-linha curta"></div>
        </div>
      </div>
    </div>

    <div v-else-if="listaEstudios.visiveis.value.length" class="grade">
      <button
        v-for="e in listaEstudios.visiveis.value"
        :key="e.id"
        class="cartao"
        type="button"
        :title="`Ver ${e.nome}`"
        @click="abrir(e)"
      >
        <div class="logo" :class="{ encerrado: e.situacao === 'encerrado' }">
          <img v-if="e.logo" :src="e.logo" :alt="`Logo de ${e.nome}`" loading="lazy" />
          <span v-else aria-hidden="true">{{ inicial(e.nome) }}</span>
        </div>
        <div class="info">
          <strong>{{ e.nome }}</strong>
          <span v-if="detalhe(e)">{{ detalhe(e) }}</span>
          <span v-if="e.situacao === 'encerrado'" class="selo">Encerrado</span>
        </div>
        <IconeApp nome="seta-direita" class="seta" />
      </button>
    </div>

    <p v-else class="vazio">
      {{ lista.length ? 'Nenhum estúdio encontrado para essa busca.' : 'Nenhum estúdio cadastrado ainda.' }}
    </p>

    <div v-if="listaEstudios.restantes.value > 0" class="mais">
      <button class="btn carregar-mais primary-line" type="button" @click="listaEstudios.carregarMais()">
        Carregar mais ({{ listaEstudios.restantes.value }})
      </button>
    </div>
  </div>
</template>

<style scoped>
.estudios { width: min(1040px, calc(100% - 32px)); margin: 0 auto 48px; }
.topo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; } /* não cresce até a largura da busca */
.topo :deep(.busca-lista) { margin: 0; }
.filtros { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; }
.contagem { margin: 16px 4px 8px; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }

.grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 8px; }
.cartao {
  display: flex; align-items: center; gap: 16px; width: 100%; min-width: 0; padding: 8px;
  border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.06);
  font: inherit; color: inherit; text-align: left; cursor: pointer; animation: subir 0.25s ease both;
}
.cartao:hover, .cartao:focus-visible { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); outline: none; }
.logo {
  width: 52px; height: 52px; flex: 0 0 auto; display: grid; place-items: center; overflow: hidden; border-radius: 12px;
  background: radial-gradient(circle at 50% 30%, rgba(var(--gold-rgb), 0.16), transparent 60%), var(--ink-2);
  color: var(--gold); font-family: var(--display); font-size: 22px; font-weight: 700;
}
.logo img { width: 86%; height: 86%; object-fit: contain; }
.logo.encerrado img { filter: grayscale(100%); }
.info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.info strong { font-family: var(--ui); font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info span { color: var(--muted); font-family: var(--ui); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info .selo {
  justify-self: start; padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(217, 138, 120, 0.5);
  color: #d98a78; font-size: 10.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
}
.seta { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.cartao-esqueleto { cursor: default; animation: none; }
.esq-linha { height: 12px; border-radius: 6px; width: 70%; }
.esq-linha.curta { width: 40%; }
.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 13px; }
.mais { display: flex; justify-content: center; margin-top: 24px; }
@media (max-width: 560px) {
  .estudios { width: calc(100% - 24px); }
  .logo { width: 44px; height: 44px; font-size: 18px; }
  .info strong { font-size: 13.5px; }
}
</style>
