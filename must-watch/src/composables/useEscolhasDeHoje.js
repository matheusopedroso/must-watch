/*
 * "O que eu quero ver hoje?" — a CONVERSA: as perguntas (ou a frase), a busca, as trocas.
 *
 * O modal (ModalQueroVerHoje.vue) só desenha e navega; tudo o que decide mora aqui, e as
 * regras em si estão em utils/queroVerHoje.js (puro, testado). O que a pessoa já tem na mão
 * vem de useAcervoDeHoje.js.
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * Firestore: ZERO. Quero ver, listas, histórico e avaliações já estão em memória.
 * TMDB: uma chamada de `discover` por busca — só quando o que a pessoa separou não enche as
 * três vagas, ou no "Me surpreenda" (que precisa de título de fora). Os finalistas que vêm do
 * Quero ver e das listas são conferidos (duração e onde assistir, uma consulta por título, em
 * cache): no máximo 6 por rodada, e nenhum é conferido duas vezes. Os logos das três
 * escolhas: até 3 consultas, em cache. "Não hoje" e "Já vi" não consultam nada novo.
 *
 * "Só nos meus streamings" (o chip da Início) vale aqui: o discover já pede filtrado, e o que
 * a pessoa salvou só entra se estiver num dos streamings dela.
 *
 * "Pouco tempo": o próximo episódio da série em andamento vem em 1º.
 */
import { computed, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { descobrir, duracaoEOnde, ondeAssistir } from '@/services/tmdb/descoberta'
import { buscarPorFrase } from '@/services/jargao'
import { useHistoricoStore } from '@/stores/historico'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { useAcervoDeHoje } from '@/composables/useAcervoDeHoje'
import { paisAtual } from '@/utils/regiao'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import { casaComLeitura, entendeu, interpretar, leituraVerificavel } from '@/utils/jargao'
import {
  CHAVE_RESPOSTA,
  PERGUNTAS,
  RESPOSTA_PADRAO,
  TEMPOS_COM_EPISODIO,
  comEpisodio,
  episodioParaHoje,
  escolherConferindo,
  filtroDeStreaming,
  parametrosDaResposta,
  primeiroDeOutroGenero,
  respostaCompleta,
  respostaGuardada,
  sementeDoDia,
  trocarNaLista,
} from '@/utils/queroVerHoje'

export const MAX_ESCOLHAS = 3
/* quantos candidatos próprios bastam antes de valer a pena pedir ao TMDB */
const CANDIDATOS_SUFICIENTES = 24
/* a peneira da busca por frase é neutra: quem escreveu "terror violento" não quer a "pegada" tirando terror */
const PENEIRA_DA_FRASE = { tempo: 'aberto', companhia: 'sozinho', pegada: 'qualquer' }

export function useEscolhasDeHoje() {
  const historico = useHistoricoStore()
  const config = useConfigStore()
  const ui = useUiStore()
  const acervo = useAcervoDeHoje()

  /* ── a pergunta ─────────────────────────────────────────────────────────── */

  /* a última resposta usada, guardada no aparelho: o modal já abre com ela marcada */
  const guardada = useLocalStorage(CHAVE_RESPOSTA, { ...RESPOSTA_PADRAO })
  const resposta = ref(respostaGuardada(guardada.value))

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

  /* "Só nos meus streamings" ligado (o chip da Início): o mesmo Set que o banner e o carrossel usam */
  const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))

  /* ── a resposta ─────────────────────────────────────────────────────────── */

  const escolhas = ref([])
  const buscando = ref(false)
  const vazio = ref(false)
  const rodada = ref(0)
  /* o que já foi oferecido nesta conversa: é o que faz o "Trocar" trazer outros, e não os mesmos */
  const jaOferecidos = ref(new Set())
  /* o que já foi conferido no TMDB (chave → { duracao, provedores }): vale enquanto o app estiver aberto */
  const extras = new Map()
  /* a última busca, para trocar UMA vaga sem refazer tudo */
  let ultima = null // { candidatos, peneira, contexto, opcoes, conferindo, emAndamento }

  /* com resultado na tela, as perguntas recolhem: o que importa passa a ser o que eu achei */
  const mostrandoResultado = computed(() => escolhas.value.length > 0 || vazio.value)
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

  /* com resultado na tela, "Mudar" volta às perguntas (a resposta continua marcada) */
  function recomecar() {
    escolhas.value = []
    vazio.value = false
  }

  /* fechar o modal encerra a conversa — ninguém quer ver a resposta de ontem ao reabrir */
  function encerrar() {
    frase.value = ''
    rodada.value = 0
    reiniciar()
  }

  /* ── onde assistir das escolhas (os logos chegam depois dos títulos) ──────── */

  const onde = ref({}) // chave -> provedores | null
  async function buscarOnde(achadas) {
    const faltam = achadas.map((i) => i.midia).filter((m) => !(m.chave in onde.value))
    const conferidos = {}
    for (const m of faltam) {
      const conferido = extras.get(m.chave)
      if (conferido && 'provedores' in conferido) conferidos[m.chave] = conferido.provedores
    }
    const pedir = faltam.filter((m) => !(m.chave in conferidos))
    const vindos = await Promise.all(pedir.map((m) => ondeAssistir(m.tipo, m.id).catch(() => null)))
    onde.value = { ...onde.value, ...conferidos, ...Object.fromEntries(pedir.map((m, i) => [m.chave, vindos[i]])) }
  }
  const ondeDe = (m) => resumoOndeAssistir(onde.value[m.chave], meus.value, { maxStreaming: 3, maxLoja: 1 })
  const nomeProvedor = (p) => analisarProvedor(p.nome).nome

  /* ── a busca ────────────────────────────────────────────────────────────── */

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
   * Frase: o dicionário (utils/jargao.js) vira parâmetros e o TMDB responde. O que a pessoa
   * salvou entra também quando a frase só pede o que dá para conferir no próprio item — tipo,
   * gênero, década ("terror anos 80") —, sem consulta nenhuma. Com palavra-chave ("besteirol"),
   * idioma ou nota, não entra: o item salvo não guarda isso.
   */
  async function candidatosDaFrase(mapa, contexto, pagina) {
    const proprios = leituraVerificavel(leitura.value)
      ? [...mapa.values()].filter((m) => !contexto.vistos.has(m.chave) && casaComLeitura(m, leitura.value))
      : []
    const { tipo, params } = await buscarPorFrase(frase.value)
    const { midias } = await descobrir(tipo, { ...params, ...filtroDeStreaming([...meus.value], paisAtual()), page: pagina })
    for (const m of midias) contexto.doTmdb.add(m.chave)
    return [...proprios, ...midias]
  }

  /*
   * Perguntas: primeiro o que é dela (Quero ver e listas, sem o que já viu). O TMDB só entra
   * quando isso não dá base para escolher — ou no "Me surpreenda", que precisa de título de fora.
   */
  async function candidatosDasPerguntas(mapa, contexto, pagina, surpresa) {
    const proprios = [...mapa.values()].filter((m) => !contexto.vistos.has(m.chave))
    if (proprios.length >= CANDIDATOS_SUFICIENTES && !surpresa) return proprios
    return [...proprios, ...await doTmdb(contexto, pagina)]
  }

  async function decidir() {
    if (!podeBuscar.value || buscando.value) return
    buscando.value = true
    vazio.value = false
    rodada.value += 1
    try {
      const { mapa, emListas } = acervo.proprio()
      const contexto = {
        ...acervo.contexto({ mapa, emListas }, { meusStreamings: meus.value, extras }),
        jaOferecidos: jaOferecidos.value,
        doTmdb: new Set(), // já filtrados pelo TMDB: não precisam ser conferidos
      }
      const pagina = 1 + (rodada.value - 1) % 3 // "Trocar" também vira a página, não só a semente
      /* "Me surpreenda" vale só nas perguntas: a frase já diz o que a pessoa quer */
      const surpresa = !porFrase.value && resposta.value.pegada === 'qualquer'
      const peneira = porFrase.value ? PENEIRA_DA_FRASE : resposta.value

      if (!porFrase.value) guardada.value = { ...resposta.value } // a próxima abertura já vem com esta
      let candidatos = porFrase.value
        ? await candidatosDaFrase(mapa, contexto, pagina)
        : await candidatosDasPerguntas(mapa, contexto, pagina, surpresa)

      const opcoes = {
        max: MAX_ESCOLHAS,
        semente: sementeDoDia(rodada.value),
        // na frase, título sem nada de pessoal fica SEM motivo: a linha-resumo já diz por que estão ali
        motivoPadrao: porFrase.value ? '' : undefined,
        surpresa,
      }

      /*
       * "Pouco tempo": a série em andamento vem primeiro e ocupa uma vaga. Entra em
       * `jaOferecidos` já aqui, para a mesma série não sair de novo do Quero ver nas outras vagas.
       */
      const emAndamento = !porFrase.value && TEMPOS_COM_EPISODIO.includes(peneira.tempo) ? await acervo.seriesEmAndamento() : []
      const reservarEpisodio = (ctx) => {
        const achado = episodioParaHoje(emAndamento, peneira, ctx)
        if (achado) jaOferecidos.value.add(achado.midia.chave)
        opcoes.max = MAX_ESCOLHAS - (achado ? 1 : 0)
        return achado
      }
      let episodio = reservarEpisodio(contexto)

      const conferindo = { conferir: (m) => duracaoEOnde(m.tipo, m.id) }
      let achadas = await escolherConferindo(candidatos, peneira, contexto, opcoes, conferindo)

      // o que ela salvou não encheu as vagas depois de conferido? Aí sim pede ao TMDB
      if (!porFrase.value && achadas.length < opcoes.max && !contexto.pediuTmdb) {
        candidatos = [...candidatos, ...await doTmdb(contexto, pagina)]
        achadas = await escolherConferindo(candidatos, peneira, contexto, opcoes, conferindo)
      }

      // acabaram os títulos novos? O "Trocar" recomeça a rodada em vez de não responder nada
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

  /* ── trocar uma escolha só ("Não hoje" / "Já vi") ───────────────────────── */

  /*
   * Troca SÓ aquela vaga, com o que a última busca já trouxe: os mesmos candidatos, a mesma
   * peneira, as conferências já feitas. Nenhuma consulta nova, a não ser conferir um título
   * salvo que ainda não tinha sido conferido.
   */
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
      const seguinte = await acervo.seguinteDaSerie(m.chave)
      const semEsta = new Set([...jaOferecidos.value].filter((k) => k !== m.chave))
      const ep = seguinte && ultima ? episodioParaHoje([seguinte], ultima.peneira, { ...ultima.contexto, jaOferecidos: semEsta }) : null
      return ep || substituto(item)
    })
    ui.avisar(`T${temporada} · E${episodio} marcado como visto ✓`, {
      desfazer: () => { historico.desmarcarEpisodio(m.chave, temporada, episodio); devolver(item, novo) },
    })
  }

  return {
    // a pergunta
    resposta, frase, leitura, porFrase, fraseServe, podeBuscar, meus, escolher,
    // a resposta
    escolhas, buscando, vazio, trocando, mostrandoResultado, resumoDaBusca, ondeDe, nomeProvedor,
    // as ações
    decidir, recomecar, encerrar, naoHoje, jaVi,
  }
}
