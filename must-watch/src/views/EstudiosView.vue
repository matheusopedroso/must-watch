<script setup>
/*
 * Central dos estúdios: todos os estúdios cadastrados, no padrão das telas de conteúdo
 * (TopoPagina com a situação em abas, BarraFiltros com a busca) e em cartões de cena (16:9) com o
 * logo — estúdio não tem rosto nem pôster. Carrega de 48 em 48, sozinho ao chegar perto do fim.
 * A lista vem do cache da store (1 dia); "atualizar" força a leitura do Firestore.
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaEstudio } from '@/utils/rotasPessoa'
import { useEstudiosStore } from '@/stores/estudios'
import { useContaStore } from '@/stores/conta'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import Abas from '@/components/Abas.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoAtualizar from '@/components/BotaoAtualizar.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
// "Juntar estúdios" (admin): só carrega quando abre
const ModalJuntarEstudios = defineAsyncComponent(() => import('@/components/admin/ModalJuntarEstudios.vue'))
// "Consertar estúdios" (admin): os nomes que não são estúdio (só carrega quando abre)
const ModalConsertarEstudios = defineAsyncComponent(() => import('@/components/admin/ModalConsertarEstudios.vue'))
const consertando = ref(false)
import { useAdminEstudio } from '@/composables/useAdminEstudio'
import { avisoTransferencia, opcoesDoEstudioNaLista, revisaoDosEstudios, separarDatas } from '@/utils/estudio'
import { useUiStore } from '@/stores/ui'
import { ORDENS_POR_TITULOS, opcoesDeOrdemPorTitulos, ordenarPorTitulos } from '@/utils/ordemPorTitulos'
import { plural } from '@/utils/numeros'

const router = useRouter()
const estudios = useEstudiosStore()
const conta = useContaStore()
const carregando = ref(false)
const situacao = ref('todos')

/* a ordem: mais títulos (padrão; os números vêm do índice, utils/indiceEstudios.js) ou A → Z */
const ordem = ref('titulos')
const ordensAbertas = ref(false)
const infoOrdem = computed(() => ORDENS_POR_TITULOS.find((o) => o.id === ordem.value) || ORDENS_POR_TITULOS[0])
const opcoesDeOrdem = computed(() => opcoesDeOrdemPorTitulos(ordem.value))
const lista = computed(() => ordenarPorTitulos(estudios.ordenados, ordem.value))
const temEncerrados = computed(() => lista.value.some((e) => e.situacao === 'encerrado'))
/* admin: os cadastros a revisar (utils/estudio.js → revisaoDosEstudios), como nos dubladores */
const souAdmin = computed(() => Boolean(conta.usuario?.admin)) // (o ehAdmin do menu vem mais abaixo)
const revisao = computed(() => (souAdmin.value ? revisaoDosEstudios(lista.value) : new Map()))
const naRevisao = (e) => ['suspeito', 'parecido'].includes(situacao.value) && revisao.value.get(e.id)?.tipo === situacao.value
const listaEstudios = useListaPesquisavel(lista, {
  textoDe: (e) => [e.nome, e.localizacao, e.fundacao],
  filtro: (e) => situacao.value === 'todos' || e.situacao === situacao.value || naRevisao(e),
  porPagina: 48,
})
watch([situacao, ordem], () => listaEstudios.voltarAoInicio())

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
const detalhe = (e) => (naRevisao(e) ? revisao.value.get(e.id).texto : null) || [e.localizacao, e.fundacao && `desde ${separarDatas(e.fundacao, ' · ')}`].filter(Boolean).join(' · ')
const abrir = (e) => irPara(router, rotaEstudio(e?.id))
const seloDe = (e) => (e.obras ? plural(e.obras, 'título', 'títulos') : '')

/*
 * Admin: o "⋮" de cada cartão. "Desativar" age aqui mesmo (useAdminEstudio, o mesmo da página);
 * "Editar" abre a página do estúdio já na edição (?editar=1) — a lista só tem os dados leves, e
 * editar daqui apagaria a descrição e o resto que ela não carrega.
 */
const estudoMenu = ref(null) // o cartão com o menu aberto
const estudoAcao = ref(null) // em quem a ação age (o menu fecha antes da confirmação terminar)
const { ehAdmin, escolherAdmin } = useAdminEstudio({ estudo: estudoAcao })
const juntando = ref(false)
const opcoesMenu = computed(() => opcoesDoEstudioNaLista(estudoMenu.value, revisao.value.get(estudoMenu.value?.id)))
function escolherAcao(acao) {
  const e = estudoMenu.value
  if (!e) return
  if (acao === 'juntar') return juntar(e, revisao.value.get(e.id)?.alvo)
  if (acao === 'separar') return tirarJunto(e, revisao.value.get(e.id)?.nomes || [])
  if (acao === 'editar') {
    router.push({ name: 'estudio', params: { id: e.id }, query: { editar: '1' } })
    return
  }
  estudoAcao.value = e
  escolherAdmin(acao) // desativar: pede confirmação e tira da lista (stores/estudios.js)
}

/*
 * "Juntar com …" (Parecidos): todas as dublagens passam para o estúdio com mais títulos e este sai
 * da lista (a mesma transferência da página do estúdio, com "desativar a origem").
 */
const ui = useUiStore()
async function juntar(e, alvo) {
  if (!alvo) return
  if (!(await ui.confirmar({
    grupo: 'Estúdio parecido',
    titulo: `Juntar ${e.nome} com ${alvo.nome}?`,
    mensagem: `As dublagens de ${e.nome} passam para ${alvo.nome}, e ${e.nome} sai da lista. Não dá para desfazer.`,
    confirmar: 'Juntar',
  }))) return
  const r = await estudios.transferir(e, alvo.nome, { desativarOrigem: true })
  ui.avisar(r ? avisoTransferencia(r.obras.length, r.destino.nome) : 'Não foi possível juntar agora')
}
/* "Tirar o cadastro junto" (Suspeitos): os títulos já contam para cada estúdio; só o cadastro sai */
async function tirarJunto(e, nomes) {
  if (!(await ui.confirmar({
    grupo: 'Estúdio junto',
    titulo: `Tirar ${e.nome} da lista?`,
    mensagem: `Os títulos continuam contando para ${new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(nomes)}. Dá para reativar pela página do estúdio.`,
    confirmar: 'Tirar da lista',
  }))) return
  const ok = await estudios.definirDesativado(e.id, e.nome, true)
  ui.avisar(ok ? `${e.nome} saiu da lista` : 'Não foi possível tirar agora')
}

/* a situação vira abas no topo, com quantos em cada (só quando há encerrados) */
const abasSituacao = computed(() => [
  { id: 'todos', rotulo: 'Todos', total: lista.value.length },
  { id: 'ativo', rotulo: 'Em atividade', total: lista.value.filter((e) => e.situacao !== 'encerrado').length },
  { id: 'encerrado', rotulo: 'Encerrados', total: lista.value.filter((e) => e.situacao === 'encerrado').length },
  // admin: nome que junta estúdios (desativar) e parecidos com outro (transferir, pela página dele)
  ...(souAdmin.value ? [
    { id: 'suspeito', rotulo: 'Suspeitos', total: [...revisao.value.values()].filter((r) => r.tipo === 'suspeito').length },
    { id: 'parecido', rotulo: 'Parecidos', total: [...revisao.value.values()].filter((r) => r.tipo === 'parecido').length },
  ] : []),
])
const resumo = computed(() => {
  const n = listaEstudios.filtrados.value.length
  return plural(n, 'estúdio', 'estúdios')
})
/*
 * Cartão em cena (16:9): o logo no meio, sobre ele mesmo desfocado (o mesmo fundo da página do
 * estúdio). Cena pede menos por linha que pôster: 4 no computador, 3 · 2 no tablet e 2 no celular
 * (a lista é longa: 1 por linha fazia rolar demais) — as variáveis da .grade-colunas
 * (assets/components/_grade-colunas.scss).
 */
const COLUNAS_CENA = { '--colunas-xl': 4, '--colunas-largo': 4, '--colunas': 3, '--colunas-tablet': 2, '--colunas-movel': 2 }
</script>

<template>
  <TopoPagina titulo="Estúdios" :resumo="resumo" descricao="Os estúdios de dublagem do Brasil, os filmes e séries que dublaram e as vozes de cada um.">
    <!-- as abas já aparecem enquanto a lista chega (quase sempre há encerrados): o topo não cresce depois -->
    <template v-if="temEncerrados || ehAdmin || (carregando && !lista.length)" #direita><Abas v-model="situacao" :abas="abasSituacao" rotulo="Situação" direita /></template>
  </TopoPagina>

  <BarraFiltros>
    <BuscaLista v-model="listaEstudios.busca.value" class="busca" :aproximado="listaEstudios.aproximado.value" placeholder="Buscar estúdio, cidade ou ano" rotulo="Buscar estúdios" />
    <template #direita>
      <!-- reler a lista inteira: só quem está no beta (no visitante, cada toque custaria a coleção toda) -->
      <BotaoAtualizar v-if="conta.acesso" :carregando="carregando" @atualizar="carregar(true)" />
      <button v-if="ehAdmin" class="btn-secundario pequeno" type="button" @click="juntando = true">Juntar estúdios…</button>
      <button v-if="ehAdmin" class="btn-secundario pequeno" type="button" @click="consertando = true">Consertar estúdios…</button>
      <BotaoOrdenar :atual="infoOrdem.rotulo" :ativo="ordem !== ORDENS_POR_TITULOS[0].id" @click="ordensAbertas = true" />
    </template>
  </BarraFiltros>

  <div class="estudios">
    <!-- primeira carga: esqueleto no formato dos cartões -->
    <div v-if="carregando && !lista.length" class="grade-colunas" :style="COLUNAS_CENA" aria-busy="true">
      <div v-for="n in 8" :key="n" class="d-grid gap-sx">
        <div class="esqueleto cena radius-default"></div>
        <div class="esqueleto esq-linha"></div>
      </div>
    </div>

    <ul v-else-if="listaEstudios.visiveis.value.length" class="grade-colunas m-0 p-0" :style="COLUNAS_CENA">
      <li v-for="e in listaEstudios.visiveis.value" :key="e.id" class="item">
        <button class="cartao d-grid gap-sx p-0" type="button" :title="`Ver ${e.nome}`" @click="abrir(e)">
          <span class="cena radius-default flex-center" :class="{ encerrado: e.situacao === 'encerrado' }" :style="e.logo ? { '--logo': `url(${e.logo})` } : undefined">
            <img v-if="e.logo" :src="e.logo" alt="" class="logo" loading="lazy" referrerpolicy="no-referrer" />
            <span v-else class="inicial" aria-hidden="true">{{ inicial(e.nome) }}</span>
            <!-- "N títulos" no canto, como nos retratos dos dubladores -->
            <span v-if="seloDe(e)" class="selo selo-total radius-pilula">{{ seloDe(e) }}</span>
            <span v-if="e.situacao === 'encerrado'" class="selo selo-encerrado radius-pilula">Encerrado</span>
          </span>
          <strong class="nome">{{ e.nome }}</strong>
          <small v-if="detalhe(e)" class="detalhe">{{ detalhe(e) }}</small>
        </button>
        <!-- fora do cartão (que é um botão): botão dentro de botão não vale -->
        <BotaoMaisAcoes v-if="ehAdmin" class="acoes" compacto :rotulo="`Ações de admin para ${e.nome}`" @click="estudoMenu = e" />
      </li>
    </ul>

    <p v-else class="vazio">
      {{ lista.length ? 'Nenhum estúdio encontrado para essa busca.' : 'Nenhum estúdio cadastrado ainda.' }}
    </p>

    <div v-if="listaEstudios.restantes.value > 0" class="mais d-flex justify-center">
      <BotaoCarregarMais automatico :restantes="listaEstudios.restantes.value" @carregar="listaEstudios.carregarMais()" />
    </div>

    <ModalJuntarEstudios v-if="ehAdmin" :aberto="juntando" @fechar="juntando = false" />
    <ModalConsertarEstudios v-if="ehAdmin" :aberto="consertando" @fechar="consertando = false" />
    <ModalAcoes :aberto="ordensAbertas" titulo="Ordenar" subtitulo="Estúdios" :opcoes="opcoesDeOrdem" @escolher="ordem = $event" @fechar="ordensAbertas = false" />
    <ModalAcoes
      :aberto="Boolean(estudoMenu)"
      :titulo="estudoMenu?.nome || ''"
      subtitulo="Ações de admin"
      :opcoes="opcoesMenu"
      @escolher="escolherAcao"
      @fechar="estudoMenu = null"
    />
  </div>
</template>

<style scoped>
.estudios { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 48px; }
.busca { width: min(400px, 100%); }
.busca :deep(.busca-lista) { margin: 0; }
.item { position: relative; min-width: 0; list-style: none; animation: subir 0.25s ease both; }
/* o "⋮" do admin no canto, no vidro escuro (aparece sobre qualquer logo) */
.acoes {
  position: absolute; top: 8px; right: 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.16); background: rgba(var(--ink-rgb), 0.72); color: var(--cream);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
}
.acoes:hover { background: rgba(var(--ink-rgb), 0.9); border-color: rgba(var(--gold-rgb), 0.5); }

.cartao { width: 100%; min-width: 0; align-content: start; border: 0; background: none; color: var(--cream); font: inherit; text-align: left; cursor: pointer; }
/* a cena: o logo desfocado no fundo (cor do próprio estúdio), um véu e o logo inteiro no meio */
.cena {
  position: relative; aspect-ratio: 16 / 9; overflow: hidden; isolation: isolate;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: radial-gradient(circle at 50% 40%, rgba(var(--gold-rgb), 0.14), transparent 65%), var(--ink-2);
  transition: border-color 0.2s, transform 0.2s;
}
.cena::before {
  content: ''; position: absolute; inset: -20%; z-index: -2;
  background: var(--logo, none) center / cover no-repeat; filter: blur(28px) saturate(1.3); opacity: 0.45;
}
.cena::after { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, rgba(var(--ink-rgb), 0.1), rgba(var(--ink-rgb), 0.55)); }
.cartao:hover .cena, .cartao:focus-visible .cena { border-color: rgba(var(--gold-rgb), 0.5); transform: translateY(-2px); }
.cartao:focus-visible { outline: none; }
.logo { max-width: 56%; max-height: 52%; object-fit: contain; filter: drop-shadow(0 8px 24px rgba(0, 0, 0, 0.45)); }
.encerrado .logo { filter: grayscale(100%) drop-shadow(0 8px 24px rgba(0, 0, 0, 0.45)); }
.inicial { color: var(--gold); font-family: var(--display); font-size: 3rem; font-weight: 700; }
.selo {
  position: absolute; left: 8px; padding: 4px 8px;
  background: rgba(var(--veu-rgb), 0.82); backdrop-filter: blur(6px);
  font-family: var(--ui); font-size: 0.75rem; font-weight: 800;
}
/* o mesmo selo do canto dos retratos (pessoa/RetratoVoz.vue) */
.selo-total { top: 8px; color: var(--gold); }
.selo-encerrado {
  bottom: 8px; border: 1px solid rgba(var(--erro-rgb), 0.5); color: var(--erro);
  font-size: 0.6562rem; letter-spacing: 0.1em; text-transform: uppercase;
}
.nome { font-family: var(--ui); font-size: 0.9375rem; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cartao:hover .nome { color: var(--gold); }
.detalhe { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.esq-linha { height: 14px; width: 60%; border-radius: 8px; }
@media (max-width: 560px) {
  .inicial { font-size: 2rem; }
  .nome { font-size: 0.875rem; }
}
.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 0.875rem; }
.mais { margin-top: 24px; }
</style>
