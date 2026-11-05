<script setup>
import { useCompartilhar } from '@/composables/useCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ref, computed, defineAsyncComponent, nextTick, reactive } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import HeroLista from '@/components/HeroLista.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import ModalCapaLista from '@/components/ModalCapaLista.vue'
import ModalBannerLista from '@/components/ModalBannerLista.vue'
import ChipDublagem from '@/components/ChipDublagem.vue'
import ChipStreaming from '@/components/ChipStreaming.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import SeletorFormato from '@/components/SeletorFormato.vue'
import { useFormatoDaTela } from '@/composables/useFormatoDaTela'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'
import { useSeloDeSaida } from '@/composables/useSaidasDoStreaming'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { IDS_STATUS, filtrarPorStatus, opcoesDeStatus } from '@/utils/statusTitulo'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import { useFiltroStreaming } from '@/composables/useFiltroStreaming'
import { useDuracoesDaLista } from '@/composables/useDuracoesDaLista'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { usePlano } from '@/composables/usePlano'
import { ORDENS_LISTA, comOrdemDaLista, infoDaOrdem, ordemAplicada, ordenarItens } from '@/utils/ordenarLista'
import { formatarDuracao, plural, resumoTipos } from '@/utils/midia'
import { MAX_NOME_LISTA, naOrdemDaLista, temPosicoes } from '@/utils/listas'
import { idPublico, linkListaPublica } from '@/utils/listasPublicas'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import { useCartaoLista } from '@/composables/useCartaoLista'

// a imagem para postar (o mesmo modal dos outros cartões; só baixa ao abrir)
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))

// admin: a lista vira uma coleção do Must Watch (página aberta a todos); só baixa ao abrir
const ModalColecaoDaLista = defineAsyncComponent(() => import('@/components/colecao/ModalColecaoDaLista.vue'))
const colecaoAberta = ref(false)
const colecaoMontada = ref(false)

// a roleta (sortear um título para ver hoje): o código só baixa quando alguém gira
const ModalRoleta = defineAsyncComponent(() => import('@/components/ModalRoleta.vue'))
const roletaAberta = ref(false)
const roletaMontada = ref(false)
function abrirRoleta() {
  roletaMontada.value = true
  roletaAberta.value = true
}

/* o id vem da URL (/listas/:id); "quero-ver" é a lista fixa */
const props = defineProps({ id: { type: String, required: true } })
const listas = useListasStore()
const ui = useUiStore()
const router = useRouter()

const ehQueroVer = computed(() => props.id === 'quero-ver')
const lista = computed(() => (ehQueroVer.value ? null : listas.listaPorId(props.id)))
const existe = computed(() => ehQueroVer.value || Boolean(lista.value))
const nome = computed(() => (ehQueroVer.value ? 'Quero ver' : (lista.value?.nome ?? '')))
// lista numerada (importada com ordem): na ordem dela, #1 primeiro (utils/listas.js)
const itens = computed(() => (ehQueroVer.value ? listas.queroVer : naOrdemDaLista(lista.value?.itens ?? [])))
const numerada = computed(() => !ehQueroVer.value && temPosicoes(itens.value))
// "Com dublagem" (?dublagem=1): só os títulos da lista com voz cadastrada no app
const dublagem = reactive(useFiltroDublagem())

/*
 * Ordenar (utils/ordenarLista.js): a escolha é por lista e vai com a conta
 * (config.aparencia.ordemListas). As ordens por nota são do plano pago: sem ele, vale a manual.
 */
const config = useConfigStore()
const conta = useContaStore()
const plano = usePlano()
const ordem = computed(() => ordemAplicada(config.aparencia?.ordemListas?.[props.id], plano.pode))
const ordenados = computed(() => ordenarItens(itens.value, ordem.value))
// "Mais curtos primeiro": quem não tem a duração guardada pergunta ao TMDB (e ela fica na lista)
const duracoes = useDuracoesDaLista(() => itens.value, () => ordem.value === 'duracao-asc')
/*
 * Status (utils/statusTitulo.js): os chips com bolinha (?status=assistindo) e a faixa colorida
 * embaixo de cada pôster.
 */
const { statusDe, contagem } = useStatusDosTitulos(() => itens.value)
// "Último dia", "Até sexta": o que sai do catálogo nos próximos 7 dias (dos seus streamings)
const saidaDe = useSeloDeSaida()
const status = useAbaNaUrl({ validas: ['todos', ...IDS_STATUS], padrao: 'todos', parametro: 'status' })
const opcoesStatus = computed(() => opcoesDeStatus(contagem.value, itens.value.length, status.value))
// "Nos meus streamings" (?streaming=1): o onde assistir de cada título só é consultado com o filtro ligado
const streaming = reactive(useFiltroStreaming(() => itens.value))
const visiveis = computed(() => streaming.filtrar(dublagem.filtrar(filtrarPorStatus(ordenados.value, status.value, statusDe))))
// a grade espera o que muda a ordem ou o que aparece (senão os cartões pulariam enquanto chega)
const esperando = computed(() => dublagem.esperando || streaming.esperando || duracoes.carregando.value)
// Pôster | Cena das listas (fica na conta); em cena, entradas antigas sem cena guardada ganham a do TMDB
const formato = useFormatoDaTela('lista')
// na ordem "Mais curtos primeiro", a duração aparece ao lado do ano no cartão ("2014 · 2h 49min",
// "45min por ep."): vai em `legenda`, que não entra no que se guarda da mídia (utils/midia.js → entradaDe)
const naGrade = computed(() => (ordem.value !== 'duracao-asc' ? visiveis.value : visiveis.value.map((m) => (m.duracao
  ? { ...m, legenda: `${formatarDuracao(m.duracao)}${m.tipo === 'serie' ? ' por ep.' : ''}` }
  : m))))
const visiveisComCena = useCenasDaLista(() => naGrade.value, { formato: () => formato.value })
const ordensAbertas = ref(false)
const opcoesDeOrdem = computed(() => ORDENS_LISTA.map((o, i) => ({
  id: o.id,
  rotulo: o.rotulo,
  icone: o.icone,
  ativa: o.id === ordem.value,
  selo: o.recurso && !plano.pode(o.recurso) ? o.recurso : null,
  separar: Boolean(o.recurso) && !ORDENS_LISTA[i - 1]?.recurso, // as do plano pago num grupo
})))
function escolherOrdem(id) {
  const o = infoDaOrdem(id)
  if (o.recurso && !plano.pode(o.recurso)) {
    ui.pedirPlano(o.recurso)
    return
  }
  config.aparencia = comOrdemDaLista(config.aparencia, props.id, id)
}

/* os filtros esconderam tudo: o porquê (o mais específico primeiro) */
const semResultado = computed(() => {
  if (streaming.ativo) return `Nenhum título desta lista está ${streaming.rotulo === 'Nos meus streamings' ? 'nos seus streamings' : 'em streaming'}${dublagem.ativo ? ' com dublagem' : ''} agora.`
  if (dublagem.ativo) return 'Nenhum título desta lista tem dublagem cadastrada no app ainda.'
  return 'Nenhum título da lista neste status.'
})

/* a linha de cima do banner: "Lista numerada · Pública · 20 títulos" */
const rotulo = computed(() => [
  ehQueroVer.value ? 'Quero ver' : numerada.value ? 'Lista numerada' : 'Lista',
  publica.value && 'Pública',
  itens.value.length ? subtitulo.value : 'vazia',
].filter(Boolean).join(' · '))

const subtitulo = computed(() => {
  if (!itens.value.length) return 'lista vazia'
  if (dublagem.ativo && !dublagem.esperando) return `${visiveis.value.length} de ${plural(itens.value.length, 'título', 'títulos')} com dublagem`
  const tipos = resumoTipos(itens.value)
  // só detalha "filmes · séries" quando a lista mistura os dois
  return tipos.includes('·') ? tipos : plural(itens.value.length, 'título', 'títulos')
})

function remover(item) {
  const id = props.id
  const doQueroVer = ehQueroVer.value
  if (doQueroVer) listas.removerDeQueroVer(item.chave)
  else listas.removerDaLista(id, item.chave)
  // "Desfazer" devolve o título à mesma lista
  ui.avisar(`“${item.titulo}” removido`, {
    icone: 'remover',
    desfazer: () => (doQueroVer ? listas.alternarQueroVer(item) : listas.alternarNaLista(id, item)),
  })
}

/* ── renomear (edição no próprio título) ── */
const editando = ref(false)
const novoNome = ref('')
const erroNome = ref('')
const campoNome = ref(null)

async function comecarRenomear() {
  novoNome.value = nome.value
  erroNome.value = ''
  editando.value = true
  await nextTick()
  campoNome.value?.select()
}
function salvarNome() {
  if (novoNome.value.trim() === nome.value) {
    editando.value = false
    return
  }
  const { erro } = listas.renomearLista(props.id, novoNome.value)
  if (erro) {
    erroNome.value = erro
    return
  }
  editando.value = false
  ui.avisar('Lista renomeada ✓')
}

/*
 * Lista pública: uma cópia vai para listasPublicas e ganha link; pode aparecer em Populares.
 * Precisa de conta Google (o nome e a foto aparecem como "por …").
 */
const publica = computed(() => Boolean(lista.value?.publica))
const linkPublico = () => {
  const uid = listas.uidDono()
  return uid ? linkListaPublica(idPublico(uid, props.id)) : ''
}
// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilharLink() {
  const url = linkPublico()
  if (url) compartilharNativo({ titulo: nome.value, texto: `Minha lista “${nome.value}” no Must Watch`, url })
}
async function alternarPublica() {
  if (!(await ui.exigirLogin('lista', () => alternarPublica()))) return
  if (!publica.value) {
    if (!(await ui.confirmar({
      grupo: 'Lista',
      titulo: `Tornar “${nome.value}” pública?`,
      mensagem: 'Quem tiver o link vê a lista e o seu nome, e ela pode aparecer em Listas → Populares. Você pode voltar a deixá-la privada quando quiser.',
      confirmar: 'Tornar pública',
    }))) return
    listas.alternarPublica(props.id)
    ui.avisar('Lista pública ✓', { desfazer: () => listas.alternarPublica(props.id) })
    return
  }
  if (!(await ui.confirmar({
    grupo: 'Lista',
    titulo: `Deixar “${nome.value}” privada?`,
    mensagem: 'O link para de funcionar e ela sai das Populares e das Salvas de quem tinha guardado.',
    confirmar: 'Deixar privada',
  }))) return
  listas.alternarPublica(props.id)
  ui.avisar('Lista privada')
}

/*
 * Capa: só aparece quando há pôster para escolher — "Capa" num botão que abre um modal vazio
 * é pior que não ter o botão. "Quero ver" fica de fora: ela não é uma lista editável.
 */
const capaAberta = ref(false)

/*
 * Banner (plano pago, ModalBannerLista.vue): nas listas, vai na própria lista (e na página
 * pública); no Quero ver, que nunca é público, nas preferências da conta (aparencia.bannerQueroVer).
 */
const bannerAberto = ref(false)
const banner = computed(() => (ehQueroVer.value ? config.aparencia?.bannerQueroVer : lista.value?.banner) || null)
function escolherBanner(cena) {
  if (ehQueroVer.value) {
    const { bannerQueroVer: _antigo, ...resto } = config.aparencia || {}
    config.aparencia = cena ? { ...resto, bannerQueroVer: String(cena) } : resto
  } else {
    listas.definirBannerLista(props.id, cena)
  }
  ui.avisar(cena ? 'Banner trocado ✓' : 'Banner automático ✓')
}
const temPoster = computed(() => !ehQueroVer.value && itens.value.some((i) => i.poster))

/*
 * "Vamos ver juntos?" (só no Quero ver): cria o link com os títulos dele e os seus streamings e
 * abre a página do link, onde você o manda (views/JuntosView.vue; regras: utils/juntos.js)
 */
const podeChamar = computed(() => ehQueroVer.value && conta.acesso && itens.value.filter((i) => i.poster).length >= 2)
const chamando = ref(false)
async function chamarJuntos() {
  if (chamando.value) return
  chamando.value = true
  try {
    const [{ criarJuntos }, { montarOpcoes }] = await Promise.all([import('@/repositorios/juntos'), import('@/utils/juntos')])
    const id = await criarJuntos({
      nomeDono: conta.usuario?.nome || '',
      streamingsDono: config.filtros?.streamingSelecionados || [],
      opcoes: montarOpcoes(listas.queroVer),
    })
    router.push({ name: 'juntos', params: { id } })
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para criar o link agora.')
  } finally {
    chamando.value = false
  }
}

/* a imagem para postar (utils/cartaoLista.js): a cena do topo, o nome e os primeiros pôsteres */
const cartao = useCartaoLista(() => ({ nome: nome.value, itens: itens.value, capaChave: lista.value?.capa || null, banner: banner.value }))

/* ── a folha de ações (botão ⋮ ao lado da Roleta) ── */
const acoesAbertas = ref(false)
const opcoesDaLista = computed(() => [
  { id: 'ordenar', rotulo: 'Ordenar', descricao: infoDaOrdem(ordem.value).rotulo, icone: 'filtro' },
  cartao.pode.value && { id: 'imagem', rotulo: 'Imagem para postar', descricao: 'A lista e os pôsteres num cartão', icone: 'compartilhar' },
  itens.value.length && {
    id: 'banner', rotulo: 'Banner', icone: 'imagem',
    descricao: banner.value ? 'Uma cena escolhida por você' : 'A cena do topo da lista',
    selo: plano.pode('bannerLista') ? null : 'bannerLista',
  },
  // o Quero ver não é uma lista editável: só ordenar
  ...(ehQueroVer.value ? [] : [
  publica.value && { id: 'compartilhar', rotulo: 'Compartilhar', descricao: 'O link da lista pública', icone: 'compartilhar' },
  {
    id: 'publica', icone: 'globo', ativa: publica.value,
    rotulo: publica.value ? 'Pública' : 'Tornar pública',
    descricao: publica.value ? 'Toque para deixar privada' : 'Ganha link e pode aparecer em Populares',
  },
  { id: 'renomear', rotulo: 'Renomear', icone: 'editar' },
  temPoster.value && { id: 'capa', rotulo: 'Capa', descricao: 'Um pôster ou o mosaico', icone: 'imagem' },

  conta.usuario?.admin && itens.value.length > 1 && { id: 'colecao', rotulo: 'Coleção do Must Watch', descricao: 'Admin: publicar como franquia ou temática', icone: 'carrossel' },
  { id: 'excluir', rotulo: 'Excluir lista', descricao: 'Os títulos continuam no app', icone: 'excluir', perigo: true },
  ]),
].filter(Boolean))
const ACOES = {
  ordenar: () => { ordensAbertas.value = true },
  imagem: () => cartao.abrir(),
  compartilhar: () => compartilharLink(),
  publica: () => alternarPublica(),
  renomear: () => comecarRenomear(),
  capa: () => { capaAberta.value = true },
  banner: () => {
    if (plano.pode('bannerLista')) { bannerAberto.value = true; return }
    ui.pedirPlano('bannerLista')
  },
  colecao: () => { colecaoMontada.value = true; colecaoAberta.value = true },
  excluir: () => excluir(),
}
const escolherAcao = (id) => ACOES[id]?.()

async function excluir() {
  if (!(await ui.confirmar({
    grupo: 'Lista',
    titulo: `Excluir “${nome.value}”?`,
    mensagem: 'Os títulos continuam no app, só a lista some.',
    confirmar: 'Excluir',
    perigo: true,
  }))) return
  listas.excluirLista(props.id)
  config.aparencia = comOrdemDaLista(config.aparencia, props.id, 'manual') // a ordem dela sai junto
  ui.avisar('Lista excluída')
  router.replace('/listas')
}
</script>

<template>
  <div v-if="!existe" class="sem-lista d-grid gap-default">
    <RouterLink to="/listas" class="voltar d-inline-flex align-center gap-sx"><IconeApp nome="seta-esquerda" />Listas</RouterLink>
    <EstadoVazio titulo="Lista não encontrada" texto="Ela pode ter sido excluída." />
  </div>

  <template v-else>
    <!-- o banner: cena da capa (ou do 1º título), nome, quanto você já viu e as ações -->
    <HeroLista :nome="nome" :rotulo="rotulo" :itens="itens" :capa-chave="lista?.capa || null" :banner="banner" @voltar="router.push('/listas')">
      <template v-if="editando" #titulo>
        <form class="renomear d-grid gap-sx" @submit.prevent="salvarNome">
          <input
            ref="campoNome"
            v-model="novoNome"
            class="radius-default"
            :maxlength="MAX_NOME_LISTA"
            aria-label="Nome da lista"
            @input="erroNome = ''"
          />
          <div class="d-flex gap-sx">
            <button type="button" class="btn-secundario pequeno" @click="editando = false">Cancelar</button>
            <button type="submit" class="btn-principal pequeno">Salvar</button>
          </div>
          <p v-if="erroNome" class="msg-erro m-0" role="alert">{{ erroNome }}</p>
        </form>
      </template>
      <template #acoes>
        <!-- sorteia entre os visíveis (com o filtro de dublagem ligado, só entre os dublados) -->
        <button v-if="visiveis.length > 1" class="chip roleta d-flex align-center gap-sx" type="button" @click="abrirRoleta">
          <IconeApp nome="roleta" /> Roleta
        </button>
        <!-- manda um link: a outra pessoa marca o que topa e vocês veem o que combina -->
        <button v-if="podeChamar" class="chip roleta d-flex align-center gap-sx" type="button" :aria-busy="chamando" :disabled="chamando" @click="chamarJuntos">
          <IconeApp nome="pessoa" /> Ver juntos
        </button>
        <!-- as ações da lista (compartilhar, pública, renomear, capa, excluir) na folha de ações -->
        <BotaoMaisAcoes v-if="(lista || ehQueroVer) && !editando" rotulo="Ações da lista" @click="acoesAbertas = true" />
      </template>
    </HeroLista>

    <!-- status com bolinha e "Com dublagem" à esquerda, Ordenar à direita -->
    <BarraFiltros v-if="itens.length">
      <FiltroStatus v-model="status" :opcoes="opcoesStatus" />
      <span class="divisor-filtros" aria-hidden="true" />
      <ChipDublagem v-model="dublagem.ativo" :carregando="dublagem.esperando" />
      <ChipStreaming v-model="streaming.ativo" :rotulo="streaming.rotulo" :carregando="streaming.esperando" />
      <template #direita>
        <SeletorFormato v-model="formato" />
        <BotaoOrdenar v-if="itens.length > 1" :atual="infoDaOrdem(ordem).rotulo" :ativo="ordem !== 'manual'" @click="ordensAbertas = true" />
      </template>
    </BarraFiltros>
    <p v-if="itens.length && !visiveis.length && !esperando" class="sem-dublagem txt-color-muted txt-align-center">
      {{ semResultado }}
    </p>
    <!-- os mesmos cartões da Início (formato e tamanho de Perfil → Aparência). No Quero ver, o
         coração já tira da lista; nas suas listas, o × no canto (com "Desfazer") -->
    <!-- a posição (#1, #2…) só faz sentido na ordem da própria lista -->
    <!-- o "Com dublagem" esperando o índice: os cartões em branco, em vez da grade sumir -->
    <GradeMidias v-if="itens.length && esperando" :esqueletos="Math.min(itens.length, 12)" :formato-escolhido="formato" :min-colunas="4" />
    <GradeMidias v-else-if="itens.length" :midias="visiveisComCena" :formato-escolhido="formato" :removivel="!ehQueroVer" com-ocultos :min-colunas="4" :mostrar-posicao="numerada && ordem === 'manual'" :status-de="statusDe" :saida-de="saidaDe" @remover="remover" />

    <EstadoVazio
      v-else
      :emoji="ehQueroVer ? '❤' : '🎞️'"
      :titulo="ehQueroVer ? 'Sua lista está vazia' : 'Nenhum título ainda'"
      :texto="ehQueroVer ? 'Toque no coração sobre o pôster de um filme ou série para guardá-lo aqui.' : 'Toque no ícone de marcador em qualquer filme ou série para salvar aqui.'">
      <RouterLink to="/busca" class="btn-principal medio ir-busca">Buscar títulos</RouterLink>
    </EstadoVazio>
  </template>

  <ModalCapaLista v-if="lista" :aberto="capaAberta" :lista-id="id" @fechar="capaAberta = false" />
  <ModalBannerLista v-if="existe" :aberto="bannerAberto" :itens="itens" :escolhido="banner" @escolher="escolherBanner" @fechar="bannerAberto = false" />
  <ModalAcoes v-if="existe" :aberto="acoesAbertas" :titulo="nome" :subtitulo="subtitulo" :opcoes="opcoesDaLista" @escolher="escolherAcao" @fechar="acoesAbertas = false" />
  <ModalAcoes v-if="existe" :aberto="ordensAbertas" titulo="Ordenar" :subtitulo="nome" :opcoes="opcoesDeOrdem" @escolher="escolherOrdem" @fechar="ordensAbertas = false" />
  <ModalColecaoDaLista
    v-if="colecaoMontada && lista"
    :aberto="colecaoAberta"
    :lista="{ id: lista.id, nome, banner: lista.banner || null }"
    :itens="ordenados"
    @fechar="colecaoAberta = false"
  />
  <ModalRoleta v-if="roletaMontada" :aberto="roletaAberta" :itens="visiveis" :nome="nome" @fechar="roletaAberta = false" />
  <ModalCartaoCompartilhar
    v-if="cartao.jaAbriu.value"
    :aberto="cartao.aberto.value"
    :dados="cartao.dados.value"
    :gerador="cartao.gerar"
    :nome-do-arquivo="nomeDeArquivo('lista', nome)"
    descricao="A sua lista, quanto você já viu e os primeiros pôsteres — numa imagem para postar."
    @fechar="cartao.aberto.value = false"
  />
</template>

<style scoped>
/* separa os chips de status do "Com dublagem" */
/* lista que não existe: o "‹ Listas" e o aviso, sem banner */
.sem-lista { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; padding-top: 16px; }
.sem-dublagem { margin: 0 auto; padding: 16px; max-width: 620px; font-size: 0.8125rem; }
.voltar {
  justify-self: start;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-decoration: none;
  padding: 8px 0;
}
.voltar:hover {
  color: var(--cream);
}
.voltar svg {
  width: 18px;
  height: 18px;
}
/* renomear: o campo no lugar do nome, no banner */
.renomear input {
  width: 100%;
  padding: 8px 16px;
  border: 1px solid var(--gold);
  background: rgba(var(--ink-rgb), 0.6);
  color: var(--cream);
  font-family: var(--display);
  font-size: clamp(1.5rem, 4vw, 2.5rem);
  font-weight: 600;
  outline: none;
}
/* ação principal do estado vazio: dourada, centralizada */
.ir-busca { display: flex; width: fit-content; margin: 16px auto 0; }
</style>
