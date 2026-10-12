<script setup>
/*
 * "O que eu quero ver hoje?" — as perguntas e as escolhas, num modal.
 *
 * Ficavam abertas na Início e empurravam o resto da página para baixo: três linhas de
 * pergunta antes de qualquer conteúdo, todo dia, mesmo para quem não ia usar. Na Início ficou
 * só o convite de uma linha (QueroVerHoje.vue); o resto acontece aqui.
 *
 * As regras estão em utils/queroVerHoje.js (puro, testado); aqui é juntar o que o app já tem
 * e mostrar.
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * Firestore: ZERO. Quero ver, listas, histórico e avaliações já estão em memória.
 * TMDB: uma chamada de `discover` por busca — e só quando o que a pessoa já separou não enche
 * as três vagas. Os finalistas que vêm do Quero ver e das listas são conferidos (duração e
 * onde assistir, uma consulta por título, em cache): no máximo 6 por rodada, e o "Trocar" não
 * confere de novo quem já foi conferido. Os logos das três escolhas: até 3 consultas, em cache.
 *
 * "Só nos meus streamings" (o chip da Início) vale aqui também: o discover já pede filtrado,
 * e o que a pessoa salvou só entra se estiver num dos streamings dela.
 *
 * "Pouco tempo": o próximo episódio da série em andamento vem em 1º (até 3 séries resolvidas,
 * as mais recentes — as mesmas consultas do "Continuar assistindo", que já estão em cache).
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import ModalBase from './ModalBase.vue'
import { descobrir, duracaoEOnde, imagem, ondeAssistir } from '@/services/tmdb'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useContinuarStore } from '@/stores/continuar'
import { useProgressoStore } from '@/stores/progresso'
import { proximoEpisodio } from '@/services/proximoEpisodio'
import { agruparEpisodios } from '@/utils/proximoEpisodio'
import { dataDoGrupo, maisRecentes } from '@/utils/filaContinuar'
import { estaOculto } from '@/utils/naoMostrar'
import { paisAtual } from '@/utils/regiao'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import { casaComLeitura, entendeu, interpretar, leituraVerificavel } from '@/utils/jargao'
import { buscarPorFrase } from '@/services/jargao'
import {
  CHAVE_RESPOSTA,
  PERGUNTAS,
  RESPOSTA_PADRAO,
  TEMPOS_COM_EPISODIO,
  comEpisodio,
  episodioParaHoje,
  escolherConferindo,
  primeiroDeOutroGenero,
  respostaGuardada,
  trocarNaLista,
  filtroDeStreaming,
  generosFavoritos,
  parametrosDaResposta,
  respostaCompleta,
  sementeDoDia,
} from '@/utils/queroVerHoje'

const MAX_ESCOLHAS = 3
/* quantos candidatos próprios bastam antes de valer a pena pedir ao TMDB */
const CANDIDATOS_SUFICIENTES = 24

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const listas = useListasStore()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const config = useConfigStore()
const ui = useUiStore()
const acompanhamento = useAcompanhamentoStore()
const continuarStore = useContinuarStore()
const progresso = useProgressoStore()
const router = useRouter()

/* a última resposta usada, guardada no aparelho: o modal já abre com ela marcada */
const guardada = useLocalStorage(CHAVE_RESPOSTA, { ...RESPOSTA_PADRAO })
const resposta = ref(respostaGuardada(guardada.value))
const escolhas = ref([])
const buscando = ref(false)
const vazio = ref(false)
const rodada = ref(0)
/* o que já foi oferecido nesta conversa: é o que faz o "Trocar" trazer outros, e não os mesmos */
const jaOferecidos = ref(new Set())

/*
 * Duas maneiras de responder à mesma pergunta:
 *   as três perguntas   para quem NÃO sabe o que quer
 *   a frase             para quem tem uma noção ("comédia besteirol anos 2000")
 * Com frase escrita, ela manda — é mais específica que qualquer combinação de três cliques.
 */
const frase = ref('')
const leitura = computed(() => interpretar(frase.value))
const porFrase = computed(() => frase.value.trim().length > 0)
const fraseServe = computed(() => entendeu(leitura.value))

const podeBuscar = computed(() => (porFrase.value ? fraseServe.value : respostaCompleta(resposta.value)))
/* com resultado na tela, as perguntas recolhem: o que importa passa a ser o que eu achei */
const mostrandoResultado = computed(() => escolhas.value.length > 0 || vazio.value)
/* "Só nos meus streamings" ligado (o chip da Início): o mesmo Set que o banner e o carrossel usam */
const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))
const resumoDaBusca = computed(() => [
  ...(porFrase.value
    ? leitura.value.entendido.map((e) => e.rotulo)
    : PERGUNTAS.map((p) => p.opcoes.find((o) => o.id === resposta.value[p.id])?.rotulo).filter(Boolean)),
  ...(meus.value.size ? ['Nos seus streamings'] : []),
])

function reiniciar() {
  // pergunta ou frase nova é conversa nova: o que foi recusado antes volta a valer
  jaOferecidos.value = new Set()
  escolhas.value = []
  vazio.value = false
  ultima = null
}

function escolher(pergunta, opcao) {
  resposta.value = { ...resposta.value, [pergunta]: opcao }
  reiniciar()
}
watch(frase, reiniciar)

/* fechar e reabrir começa do zero — ninguém quer ver a resposta de ontem */
watch(() => props.aberto, (aberto) => {
  if (aberto) return
  frase.value = ''
  rodada.value = 0
  reiniciar()
})

/* ── o que o app já tem na mão (nada disto consulta nada) ─────────────────── */

/* Map(chave → mídia) de tudo que a pessoa já separou, para os candidatos e para o gosto dela */
function acervoProprio() {
  const mapa = new Map()
  const emListas = new Map()
  for (const item of listas.queroVer || []) if (item?.chave) mapa.set(item.chave, item)
  for (const lista of listas.listas || []) {
    for (const item of lista.itens || []) {
      if (!item?.chave) continue
      if (!mapa.has(item.chave)) mapa.set(item.chave, item)
      if (!emListas.has(item.chave)) emListas.set(item.chave, lista.nome)
    }
  }
  // o histórico não vira candidato (já viu), mas diz o gênero do que ela avaliou
  for (const item of historico.itens || []) if (item?.chave && !mapa.has(item.chave)) mapa.set(item.chave, item)
  return { mapa, emListas }
}

/* o que já foi conferido no TMDB (chave → { duracao, provedores }): vale enquanto o app estiver aberto */
const extras = new Map()

function montarContexto(acervo) {
  return {
    meusStreamings: meus.value,
    extras,
    queroVer: new Set((listas.queroVer || []).map((i) => i.chave).filter(Boolean)),
    emListas: acervo.emListas,
    vistos: new Set((historico.itens || []).map((i) => i.chave).filter(Boolean)),
    generosFavoritos: generosFavoritos(avaliacoes.dados, acervo.mapa),
    ehOculto: (midia) => estaOculto(midia, config.naoMostrar),
  }
}

/* ── a busca ──────────────────────────────────────────────────────────────── */

/*
 * As séries em andamento, da mais recente para a mais antiga, com o próximo episódio. Mesma
 * ordem e mesmas exclusões do "Continuar assistindo" (pausada ou tirada de lá não volta por
 * aqui) e as mesmas consultas, que a Início já deixou em cache. Só as SERIES_EM_ANDAMENTO
 * mais recentes: quem acompanha 80 séries não paga 160 consultas para uma resposta.
 */
const SERIES_EM_ANDAMENTO = 3
async function seriesEmAndamento() {
  const registroDe = (chave) => (historico.itens || []).find((i) => i?.chave === chave)
  const dataDe = (g) => dataDoGrupo(g, registroDe(g.serieChave), (progresso.itens || {})[g.serieChave])
  const grupos = [...agruparEpisodios(historico.episodiosVistos).values()]
    .filter((g) => !acompanhamento.estaPausada(g.serieChave) && !continuarStore.estaOculto(g.serieChave, dataDe(g)))
  const recentes = maisRecentes(grupos, dataDe, SERIES_EM_ANDAMENTO)
  const resolvidas = await Promise.all(recentes.map((g) => proximoEpisodio(g).catch(() => null)))
  return resolvidas.filter(Boolean)
}

/*
 * Candidatos do TMDB, já filtrados pela resposta e por "Meus streamings". Marca em
 * `contexto.doTmdb` o que veio de lá, para não ser conferido de novo.
 */
async function doTmdb(contexto, pagina) {
  // "pouco tempo" cabe tanto num episódio quanto num filme curto: alterna a cada Trocar
  const tipo = resposta.value.tempo === 'pouco' && rodada.value % 2 === 0 ? 'serie' : 'filme'
  contexto.pediuTmdb = true
  try {
    const params = parametrosDaResposta(resposta.value, tipo, { streamings: [...meus.value], pais: paisAtual() })
    const { midias } = await descobrir(tipo, { ...params, page: pagina })
    for (const m of midias) contexto.doTmdb.add(m.chave)
    return midias
  } catch {
    return [] // sem o TMDB ainda dá para responder com o que é dela
  }
}

/*
 * Onde assistir das três escolhas, com os streamings da pessoa na frente. Quem foi conferido
 * já tem; os outros pedem `ondeAssistir` (em cache). Não segura o resultado: os logos chegam
 * depois dos títulos.
 */
const onde = ref({}) // chave -> provedores | null
async function buscarOnde(achadas) {
  const faltam = achadas.map((i) => i.midia).filter((m) => !(m.chave in onde.value))
  const conferidos = {}
  for (const m of faltam) if (extras.get(m.chave) && 'provedores' in extras.get(m.chave)) conferidos[m.chave] = extras.get(m.chave).provedores
  const pedir = faltam.filter((m) => !(m.chave in conferidos))
  const vindos = await Promise.all(pedir.map((m) => ondeAssistir(m.tipo, m.id).catch(() => null)))
  onde.value = { ...onde.value, ...conferidos, ...Object.fromEntries(pedir.map((m, i) => [m.chave, vindos[i]])) }
}
const ondeDe = (m) => resumoOndeAssistir(onde.value[m.chave], meus.value, { maxStreaming: 3, maxLoja: 1 })
const nomeProvedor = (p) => analisarProvedor(p.nome).nome

async function decidir() {
  if (!podeBuscar.value || buscando.value) return
  buscando.value = true
  vazio.value = false
  rodada.value += 1
  try {
    const acervo = acervoProprio()
    const contexto = { ...montarContexto(acervo), jaOferecidos: jaOferecidos.value }
    const pagina = 1 + (rodada.value - 1) % 3 // "Trocar" também vira a página, não só a semente

    let candidatos = []
    contexto.doTmdb = new Set() // já filtrados pelo TMDB: não precisam ser conferidos
    /*
     * "Me surpreenda" (só nas perguntas — a frase já diz o que a pessoa quer): o que ela salvou
     * pesa menos e uma vaga é de fora (utils/queroVerHoje.js). Por isso ele sempre pede ao
     * TMDB, mesmo com o Quero ver cheio: sem candidato de fora, não há surpresa possível.
     */
    const surpresa = !porFrase.value && resposta.value.pegada === 'qualquer'
    /*
     * A peneira que o motor aplica depois. Numa busca por frase ela é neutra: quem escreveu
     * "terror violento" não quer o filtro de "pegada" tirando terror das escolhas.
     */
    let peneira = resposta.value

    if (porFrase.value) {
      /*
       * Frase: o dicionário (utils/jargao.js) vira parâmetros e o TMDB responde. O que a
       * pessoa salvou entra também quando a frase só pede o que dá para conferir no próprio
       * item — tipo, gênero, década ("terror anos 80") —, sem consulta nenhuma. Com
       * palavra-chave ("besteirol"), idioma ou nota, não entra: o item salvo não guarda isso, e
       * oferecer um "besteirol" que não é besteirol é pior do que não oferecer.
       */
      peneira = { tempo: 'aberto', companhia: 'sozinho', pegada: 'qualquer' }
      const proprios = leituraVerificavel(leitura.value)
        ? [...acervo.mapa.values()].filter((m) => !contexto.vistos.has(m.chave) && casaComLeitura(m, leitura.value))
        : []
      const { tipo, params } = await buscarPorFrase(frase.value)
      const { midias } = await descobrir(tipo, { ...params, ...filtroDeStreaming([...meus.value], paisAtual()), page: pagina })
      candidatos = [...proprios, ...midias]
      for (const m of midias) contexto.doTmdb.add(m.chave)
    } else {
      guardada.value = { ...resposta.value } // a próxima abertura já vem com esta resposta
      // primeiro o que é dela: o Quero ver e as listas, sem o histórico (que já foi visto)
      const proprios = [...acervo.mapa.values()].filter((m) => !contexto.vistos.has(m.chave))
      candidatos = proprios

      /*
       * Só pede ao TMDB quando o acervo próprio não dá base para escolher. Não é economia de
       * dinheiro (o TMDB é de graça), é de tempo: a resposta sai na hora quando não precisa ir.
       */
      if (proprios.length < CANDIDATOS_SUFICIENTES || surpresa) candidatos = [...proprios, ...await doTmdb(contexto, pagina)]
    }

    const opcoes = {
      max: MAX_ESCOLHAS,
      semente: sementeDoDia(rodada.value),
      /*
       * Na busca por frase, título sem nada de pessoal fica SEM motivo: a linha-resumo acima
       * já diz por que os três estão ali, e repetir isso em cada cartão é só ruído. Quando há
       * um motivo de verdade ("está no seu Quero ver", a nota), ele continua aparecendo.
       */
      motivoPadrao: porFrase.value ? '' : undefined,
      surpresa,
    }
    /*
     * "Pouco tempo": a série em andamento vem primeiro e ocupa uma vaga. Entra em
     * `jaOferecidos` já aqui, para a mesma série não sair de novo do Quero ver nas outras vagas.
     */
    const emAndamento = !porFrase.value && TEMPOS_COM_EPISODIO.includes(peneira.tempo) ? await seriesEmAndamento() : []
    const reservarEpisodio = (ctx) => {
      const achado = episodioParaHoje(emAndamento, peneira, ctx)
      if (achado) jaOferecidos.value.add(achado.midia.chave)
      opcoes.max = MAX_ESCOLHAS - (achado ? 1 : 0)
      return achado
    }
    let episodio = reservarEpisodio(contexto)

    const conferindo = { conferir: (m) => duracaoEOnde(m.tipo, m.id) }
    let achadas = await escolherConferindo(candidatos, peneira, contexto, opcoes, conferindo)

    /*
     * O que ela salvou não encheu as três vagas depois de conferido (longo demais, fora dos
     * streamings dela)? Aí sim pede ao TMDB — o que antes só acontecia com acervo pequeno.
     */
    if (!porFrase.value && achadas.length < opcoes.max && !contexto.pediuTmdb) {
      candidatos = [...candidatos, ...await doTmdb(contexto, pagina)]
      achadas = await escolherConferindo(candidatos, peneira, contexto, opcoes, conferindo)
    }

    /*
     * Acabaram os títulos novos? Então o "Trocar" recomeça a rodada em vez de não responder
     * nada — melhor repetir um bom título do que deixar a pessoa na mão.
     */
    if (!achadas.length && !episodio && jaOferecidos.value.size) {
      jaOferecidos.value = new Set()
      const recomeco = { ...contexto, jaOferecidos: jaOferecidos.value }
      episodio = reservarEpisodio(recomeco) // a série em andamento também volta a valer
      achadas = await escolherConferindo(candidatos, peneira, recomeco, opcoes, conferindo)
    }

    achadas = comEpisodio(achadas, episodio, MAX_ESCOLHAS)
    for (const item of achadas) jaOferecidos.value.add(item.midia.chave)
    ultima = { candidatos, peneira, contexto, opcoes, conferindo, emAndamento }
    escolhas.value = achadas
    vazio.value = achadas.length === 0
    buscarOnde(achadas)
  } catch {
    ui.avisar('Não foi possível escolher agora')
  } finally {
    buscando.value = false
  }
}

/* ── trocar uma escolha só ─────────────────────────────────────────────────── */

/*
 * "Não hoje" e "Já vi" trocam SÓ aquela vaga, com o que a última busca já trouxe: os mesmos
 * candidatos, a mesma peneira, as conferências já feitas. Nenhuma consulta nova, a não ser
 * conferir um título salvo que ainda não tinha sido conferido.
 */
let ultima = null // { candidatos, peneira, contexto, opcoes, conferindo, emAndamento }
let trocas = 0
const trocando = ref(null) // chave da vaga sendo trocada

async function substituto(saindo) {
  if (!ultima) return null
  const ctx = { ...ultima.contexto, jaOferecidos: jaOferecidos.value }
  // saiu um episódio: a próxima série em andamento tem a preferência
  if (saindo.midia.proximo) {
    const ep = episodioParaHoje(ultima.emAndamento, ultima.peneira, ctx)
    if (ep) return ep
  }
  trocas += 1
  const fila = await escolherConferindo(ultima.candidatos, ultima.peneira, ctx,
    { ...ultima.opcoes, max: MAX_ESCOLHAS + 1, semente: sementeDoDia(`${rodada.value}.${trocas}`) }, ultima.conferindo)
  return primeiroDeOutroGenero(fila, escolhas.value.filter((i) => i.midia.chave !== saindo.midia.chave))
}

/* põe `achar()` no lugar de `saindo`; sem ninguém para entrar, a vaga sai */
async function colocarNoLugar(saindo, achar) {
  trocando.value = saindo.midia.chave
  try {
    const novo = await achar().catch(() => null)
    if (novo) jaOferecidos.value.add(novo.midia.chave)
    escolhas.value = trocarNaLista(escolhas.value, saindo.midia.chave, novo)
    vazio.value = escolhas.value.length === 0
    if (novo) buscarOnde([novo])
    return novo
  } finally {
    trocando.value = null
  }
}

/* desfazer: a escolha volta para a vaga (no lugar de quem entrou, ou no fim se a vaga tinha saído) */
function devolver(item, novo) {
  escolhas.value = novo ? trocarNaLista(escolhas.value, novo.midia.chave, item) : [...escolhas.value, item]
  vazio.value = false
}

function naoHoje(item) {
  if (trocando.value) return
  colocarNoLugar(item, () => substituto(item))
}

/* "Já vi": vai para Assistidos (como no banner da Início) e a vaga ganha outro título */
async function jaVi(item) {
  if (trocando.value) return
  if (!(await ui.exigirLogin('visto', () => jaVi(item)))) return
  if (item.midia.proximo) { jaViEpisodio(item); return }
  const m = item.midia
  const jaEstava = historico.jaAssistiu(m.chave)
  if (!jaEstava) historico.marcar(m, 'antes')
  const novo = await colocarNoLugar(item, () => substituto(item))
  const desfazer = jaEstava ? null : () => { historico.desmarcar(m.chave); devolver(item, novo) }
  ui.avisar(`“${m.titulo}” foi para Assistidos ✓`, { desfazer })
}

/*
 * Série em andamento: "Já vi" marca ESTE episódio (como o "Continuar assistindo") e a vaga
 * passa para o seguinte da mesma série, se ele couber hoje; senão, para outra resposta.
 */
async function jaViEpisodio(item) {
  const m = item.midia
  const { temporada, episodio } = m.proximo
  historico.marcarEpisodio(m.chave, temporada, episodio, { chave: m.chave, tipo: 'serie', id: m.id, titulo: m.titulo, poster: m.poster })
  const novo = await colocarNoLugar(item, async () => {
    const grupo = agruparEpisodios(historico.episodiosVistos).get(m.chave)
    const seguinte = grupo ? await proximoEpisodio(grupo).catch(() => null) : null
    const semEsta = new Set([...jaOferecidos.value].filter((k) => k !== m.chave))
    const ep = seguinte && ultima ? episodioParaHoje([seguinte], ultima.peneira, { ...ultima.contexto, jaOferecidos: semEsta }) : null
    return ep || substituto(item)
  })
  ui.avisar(`T${temporada} · E${episodio} marcado como visto ✓`, {
    desfazer: () => { historico.desmarcarEpisodio(m.chave, temporada, episodio); devolver(item, novo) },
  })
}

function recomecar() {
  escolhas.value = []
  vazio.value = false
}

/*
 * Abrir um título é o `ui.abrirDetalhes` — o mesmo caminho de todo cartão do app (CartaoMidia,
 * PorqueVoceViu, ColecaoTitulo…). Eu tinha feito um `router.push` à mão aqui, e um push não é
 * a mesma coisa: `abrirDetalhes` também guarda a mídia (`ui.lembrar`), que é o que faz a página
 * de detalhes desenhar na hora em vez de esperar o TMDB, e registra em "Abertos recentemente".
 *
 * Fechar ANTES de navegar é de propósito: com o modal aberto, a pilha do ModalBase ainda está
 * de pé quando a Início desmonta.
 */
function abrir(midia) {
  if (!midia?.id) return
  emit('fechar')
  // série em andamento: direto no episódio, como o card do "Continuar assistindo"
  if (midia.proximo) {
    router.push({ name: 'episodio', params: { serieId: midia.id, temporada: midia.proximo.temporada, episodio: midia.proximo.episodio } })
    return
  }
  ui.abrirDetalhes(midia)
}

const legenda = (midia) => (midia.proximo
  ? ['Série', `T${midia.proximo.temporada} · E${midia.proximo.episodio}`, midia.proximo.duracao ? `${midia.proximo.duracao} min` : null]
  : [midia.ano, midia.tipo === 'serie' ? 'Série' : 'Filme']).filter(Boolean).join(' · ')
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="O que eu quero ver hoje?" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo">O que eu quero ver hoje?</h2>
    <!-- com a resposta na tela a explicação vira ruído: o espaço é das escolhas -->
    <p v-if="!mostrandoResultado" class="desc">
      Descreva o que você quer — ou responda três coisas e eu escolho, do seu Quero ver, das
      suas listas e do que combina com você.
    </p>

    <!-- com resultado na tela as perguntas viram uma linha-resumo: o foco passa a ser a resposta -->
    <button
      v-if="mostrandoResultado"
      type="button"
      class="resumo d-flex align-center justify-between gap-sx p-sx radius-md"
      @click="recomecar"
    >
      <span class="resumo-texto">
        <span v-for="item in resumoDaBusca" :key="item" class="resumo-item">{{ item }}</span>
      </span>
      <span class="resumo-trocar">Mudar</span>
    </button>

    <template v-else>
      <!--
        A frase: para quem já tem uma noção ("comédia besteirol anos 2000"). O dicionário
        (utils/jargao.js) traduz na hora, e os chips mostram o que foi entendido — assim a
        pessoa confere antes de buscar, em vez de descobrir no resultado que "besteirol" foi
        ignorado.
      -->
      <label class="frase-campo d-flex align-center gap-sx p-sx radius-md">
        <svg class="frase-lupa" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          v-model="frase"
          type="search"
          class="frase-input"
          placeholder="ou descreva: comédia besteirol anos 2000"
          aria-label="Descreva o que você quer ver"
          @keydown.enter.prevent="decidir"
        />
      </label>

      <p v-if="porFrase" class="frase-leitura d-flex align-center gap-sx">
        <template v-if="fraseServe">
          <b v-for="item in resumoDaBusca" :key="item" class="ficha radius-pilula">{{ item }}</b>
          <span v-if="leitura.sobrou.length" class="frase-sobra">não conheço: {{ leitura.sobrou.join(', ') }}</span>
        </template>
        <span v-else class="frase-sobra">Não reconheci nada aí. Tente um gênero, uma época ou uma pegada — "terror anos 80", "comédia romântica".</span>
      </p>

      <div v-if="!porFrase" class="perguntas d-grid gap-default">
      <fieldset v-for="pergunta in PERGUNTAS" :key="pergunta.id" class="pergunta">
        <legend class="pergunta-titulo">{{ pergunta.titulo }}</legend>
        <div class="opcoes d-grid gap-sx">
          <button
            v-for="opcao in pergunta.opcoes"
            :key="opcao.id"
            type="button"
            class="opcao radius-md"
            :class="{ ativo: resposta[pergunta.id] === opcao.id }"
            :aria-pressed="resposta[pergunta.id] === opcao.id"
            @click="escolher(pergunta.id, opcao.id)"
          >
            <b>{{ opcao.rotulo }}</b>
            <small v-if="opcao.dica">{{ opcao.dica }}</small>
          </button>
        </div>
        </fieldset>
      </div>
    </template>

    <!-- as escolhas -->
    <div v-if="buscando && !escolhas.length" class="escolhas d-grid gap-sx" aria-hidden="true">
      <div v-for="n in MAX_ESCOLHAS" :key="n" class="esqueleto escolha-esqueleto radius-md" />
    </div>

    <ol v-else-if="escolhas.length" class="escolhas d-grid gap-sx">
      <li v-for="(item, i) in escolhas" :key="item.midia.chave" class="escolha-item" :class="{ trocando: trocando === item.midia.chave }" :aria-busy="trocando === item.midia.chave">
        <button type="button" class="escolha d-flex align-center gap-default p-sx radius-md" @click="abrir(item.midia)">
          <span class="escolha-capa radius-sx">
            <!-- w154: o slot tem 48px, e numa tela retina o w92 sairia borrado -->
            <img v-if="item.midia.poster" :src="imagem(item.midia.poster, 's')" :alt="item.midia.titulo" loading="lazy" decoding="async" />
            <b v-if="i === 0" class="escolha-selo">1ª</b>
          </span>
          <span class="escolha-corpo">
            <b class="escolha-titulo">{{ item.midia.titulo }}</b>
            <span class="escolha-linha d-flex align-center gap-sx">
              <small class="escolha-meta">{{ legenda(item.midia) }}</small>
              <span v-if="ondeDe(item.midia).lista.length" class="escolha-onde d-flex align-center gap-sx">
                <img
                  v-for="p in ondeDe(item.midia).lista"
                  :key="p.id"
                  class="escolha-logo radius-sx"
                  :src="imagem(p.logo, 'p')"
                  :alt="nomeProvedor(p)"
                  :title="nomeProvedor(p)"
                  loading="lazy"
                />
              </span>
            </span>
            <small v-if="item.motivo" class="escolha-motivo">{{ item.motivo }}</small>
          </span>
        </button>
        <!-- trocar só esta vaga: "Já vi" (vai para Assistidos / marca o episódio) e "Não hoje" -->
        <span class="escolha-acoes d-flex align-center gap-sx">
          <button
            type="button"
            class="botao-redondo"
            :disabled="Boolean(trocando)"
            :aria-label="item.midia.proximo ? `Já vi T${item.midia.proximo.temporada} · E${item.midia.proximo.episodio} de ${item.midia.titulo}` : `Já vi ${item.midia.titulo}`"
            :title="item.midia.proximo ? 'Já vi este episódio' : 'Já vi'"
            @click="jaVi(item)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </button>
          <button
            type="button"
            class="botao-redondo"
            :disabled="Boolean(trocando)"
            :aria-label="`Não hoje: trocar só ${item.midia.titulo}`"
            title="Não hoje"
            @click="naoHoje(item)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" />
              <path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" />
            </svg>
          </button>
        </span>
      </li>
    </ol>

    <p v-else-if="vazio" class="nada p-default radius-md">
      <template v-if="meus.size">
        Não achei nada nos seus streamings com essas respostas. Mude a pegada ou o tempo, ou
        desligue "Só nos meus streamings" na Início, e eu tento de novo.
      </template>
      <template v-else>
        Não achei nada novo com essas respostas — você já viu o que combinava. Mude a pegada ou o
        tempo e eu tento de novo.
      </template>
    </p>

    <div class="rodape d-flex align-center justify-between gap-default">
      <button type="button" class="btn contorno smaller" @click="emit('fechar')">Fechar</button>
      <button type="button" class="btn primary radius-md smaller" :disabled="!podeBuscar || buscando" @click="decidir">
        <span v-if="buscando" class="giro" aria-hidden="true" />
        {{ mostrandoResultado ? 'Trocar todos' : 'Ver o que eu achei' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0; font-family: var(--display); font-size: 24px; text-align: center; }
.desc { margin: 0 auto 24px; max-width: 40ch; color: var(--muted); font-size: 12px; line-height: 1.55; text-align: center; }

/* ── a frase ── */
.frase-campo { border: 1px solid rgba(244, 237, 224, 0.14); background: rgba(244, 237, 224, 0.04); cursor: text; }
.frase-campo:focus-within { border-color: rgba(var(--gold-rgb), 0.55); }
.frase-lupa { flex: 0 0 auto; width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; }
.frase-input { flex: 1 1 auto; min-width: 0; border: 0; background: none; color: var(--cream); font: 400 13px/1.4 var(--ui); outline: none; }
.frase-input::placeholder { color: var(--muted); }
.frase-leitura { margin: 8px 0 0; flex-wrap: wrap; min-height: 24px; }
.ficha { padding: 4px 8px; background: rgba(var(--gold-rgb), 0.14); color: var(--gold); font-size: 10.5px; font-weight: 800; }
.frase-sobra { color: var(--muted); font-size: 11px; line-height: 1.45; }
.perguntas { margin-top: 16px; }

/* ── perguntas: uma coluna por opção, para o rótulo e a dica caberem lado a lado ── */
.pergunta { margin: 0; padding: 0; border: 0; }
.pergunta-titulo { padding: 0 0 8px; color: var(--muted); font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
/* uma linha por pergunta: colunas pelo nº de opções, para as três linhas terem o mesmo ritmo */
.opcoes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pergunta:last-child .opcoes { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.opcao {
  display: grid;
  /* a grade iguala a altura das opções da linha; sem isto, quem não tem dica fica colado no topo */
  align-content: center;
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.03);
  color: var(--muted);
  font-family: var(--ui);
  text-align: center;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.opcao b { color: var(--cream); font-size: 12.5px; font-weight: 700; }
.opcao small { font-size: 10px; line-height: 1.3; }
.opcao:hover { border-color: rgba(244, 237, 224, 0.24); background: rgba(244, 237, 224, 0.06); }
.opcao.ativo { border-color: rgba(var(--gold-rgb), 0.55); background: rgba(var(--gold-rgb), 0.12); }
.opcao.ativo b { color: var(--gold); }

/* ── a linha-resumo que substitui as perguntas quando há resposta ── */
.resumo { width: 100%; border: 1px dashed rgba(244, 237, 224, 0.14); background: none; cursor: pointer; font-family: var(--ui); }
.resumo:hover { border-color: rgba(var(--gold-rgb), 0.5); }
.resumo-texto { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; color: var(--cream); font-size: 12px; font-weight: 700; text-align: left; }
.resumo-item + .resumo-item::before { content: '·'; margin-right: 8px; color: var(--muted); }
.resumo-trocar { flex: 0 0 auto; color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }

/* ── as escolhas ── */
.escolhas { margin: 16px 0 0; padding: 0; list-style: none; }
.escolha-esqueleto { height: 88px; }
/* o cartão é o li: o botão de abrir ocupa tudo e as ações ficam por cima, à direita */
.escolha-item { position: relative; transition: opacity 0.2s ease; }
.escolha-item.trocando { opacity: 0.45; pointer-events: none; }
.escolha-acoes { position: absolute; top: 50%; right: 16px; transform: translateY(-50%); }
.escolha-acoes .botao-redondo:disabled { opacity: 0.5; cursor: default; }
.escolha {
  width: 100%;
  padding-right: 96px; /* espaço das duas ações (2 × 32 + 8 + 16 de margem + 8) */
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
  cursor: pointer;
  font-family: var(--ui);
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.escolha:hover, .escolha:focus-visible { background: rgba(244, 237, 224, 0.07); border-color: rgba(var(--gold-rgb), 0.4); transform: translateY(-1px); outline: none; }
.escolha-capa { position: relative; flex: 0 0 48px; width: 48px; height: 72px; overflow: hidden; background: var(--ink-2); }
.escolha-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
.escolha-selo { position: absolute; top: 0; left: 0; padding: 2px 8px; border-radius: 0 0 8px 0; background: var(--gold); color: #140f08; font-size: 9px; font-weight: 900; }
.escolha-corpo { flex: 1 1 auto; display: grid; gap: 4px; min-width: 0; text-align: left; }
.escolha-titulo { color: var(--cream); font-family: var(--display); font-size: 15px; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.escolha-meta { color: var(--muted); font-size: 9.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.escolha-motivo { color: var(--gold); font-size: 11.5px; line-height: 1.4; }
.escolha-linha { min-width: 0; }
.escolha-logo { width: 16px; height: 16px; object-fit: cover; }

.nada { margin: 16px 0 0; border: 1px dashed rgba(244, 237, 224, 0.12); color: var(--muted); font-size: 12.5px; line-height: 1.6; text-align: center; }
.rodape { margin-top: 24px; }

@media (max-width: 460px) {
  .opcoes, .pergunta:last-child .opcoes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
