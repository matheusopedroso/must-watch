/*
 * O motor da Busca (BuscaView): digitar busca depois de uma pausa, Enter busca na hora, e
 * uma busca nova vence a anterior (token: a resposta que chegar de uma busca velha é descartada).
 * Uma busca consulta tudo junto: títulos, diretores, atores (TMDB e pessoas do app),
 * dubladores (índice do app), personagens (índice do app) e palavras-chave. As regras ficam em utils/busca.js.
 * Código ou link do IMDb/TMDB ("tt0133093", "imdb.com/title/…"): vai direto no título (utils/codigoExterno.js).
 * Pergunta sobre a dublagem ("filmes com a voz do Briggs", "quem dubla o Goku", "dublado pela
 * Delart", "Briggs e Wendel juntos"): a resposta vem no topo (utils/intencaoBusca.js → `resposta`).
 *
 *   const busca = useBusca()   // campo: ref do <input> (o template liga com ref="campo")
 */
import { onBeforeUnmount, ref } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { acharPorCodigo, buscar, buscarDiretores, buscarAtores, buscarPalavrasChave, buscarGeneros } from '@/services/tmdb/busca'
import { obrasDaPalavraChave, obrasDoGenero } from '@/services/tmdb/listas'
import { buscarPessoasLocais } from '@/repositorios/pessoas'
import { buscarPersonagens } from '@/repositorios/indices'
import { useBuscaDubladoresStore } from '@/stores/buscaDubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { useRecentesStore } from '@/stores/recentes'
import { juntarPagina, separarMidias, termosDaBusca } from '@/utils/busca'
import { codigoExterno } from '@/utils/codigoExterno'
import { estudioDaLista, interpretarBusca, responderBusca } from '@/utils/intencaoBusca'

/*
 * A resposta da pergunta: os nomes do índice de dubladores e da lista de estúdios (já no aparelho);
 * os títulos de um dublador, 1 leitura com cache (a mesma da página dele). Erro: sem resposta.
 */
async function responder(intencao, buscaDubladores) {
  if (!intencao) return null
  const [{ useDublagensStore }, { useEstudiosStore }] = await Promise.all([import('@/stores/dublagens'), import('@/stores/estudios')])
  const dublagens = useDublagensStore()
  const estudios = useEstudiosStore()
  return responderBusca(intencao, {
    buscarDublador: (t) => buscaDubladores.buscar(t, 5),
    obrasDoDublador: (id) => dublagens.obrasDublada(id),
    buscarEstudio: async (t) => estudioDaLista(await estudios.carregar(), t),
  }).catch(() => null)
}

const ATRASO_DIGITANDO = 380 // ms sem digitar até buscar
const MINIMO = 2             // letras para buscar enquanto digita

export function useBusca() {
  const buscaDubladores = useBuscaDubladoresStore()
  const pessoasStore = usePessoasStore()
  const recentes = useRecentesStore()

  const campo = ref(null)
  const texto = ref('')
  const filtro = ref('todos')
  const estado = ref('inicio') // inicio | buscando | pronto | erro
  const consulta = ref('')     // o texto da última busca pronta ("Carregar mais" usa)

  const filmes = ref([])
  const series = ref([])
  const pagina = ref(1)
  const totalPaginas = ref(1)
  const carregandoMais = ref(false)
  const diretores = ref([])
  const atores = ref([])
  const dubladores = ref([]) // dubladores brasileiros (índice do app, sem consulta extra por busca)
  const termos = ref([])
  const personagens = ref([]) // "quem dubla o Goku?" (utils/personagens.js)
  const resposta = ref(null)  // a pergunta entendida (utils/intencaoBusca.js): { tipo, pessoa(s), midias, estudio }

  const termoSelecionado = ref(null)
  const obrasTermo = ref([])
  const carregandoTermo = ref(false)

  let token = 0

  function mostrarMidias(resultado) {
    filmes.value = resultado.filmes
    series.value = resultado.series
  }

  async function executar(q) {
    executarComAtraso.cancel()
    const meu = ++token
    estado.value = 'buscando'
    const codigo = codigoExterno(q)
    if (codigo) return executarCodigo(q, codigo, meu)
    // a pergunta sobre personagem procura só o nome dele ("quem dubla o Goku" → "goku")
    const intencao = interpretarBusca(q)
    const qPersonagem = intencao && (intencao.tipo === 'personagem' || intencao.ouPersonagem) ? intencao.alvo : q
    try {
      const [res, dirs, atoresTmdb, atoresLocais, palavras, dubs, papeis, entendida] = await Promise.all([
        buscar(q, 1),
        buscarDiretores(q),
        buscarAtores(q),
        buscarPessoasLocais(q, 8),
        buscarPalavrasChave(q),
        buscaDubladores.buscar(q).catch(() => []),
        buscarPersonagens(qPersonagem).catch(() => []),
        responder(intencao, buscaDubladores),
      ])
      if (meu !== token) return
      // personagem fica na faixa de personagens; o resto ganha a resposta no topo
      resposta.value = entendida && entendida.tipo !== 'personagem' ? entendida : null

      mostrarMidias(separarMidias(res.midias))
      pagina.value = 1
      totalPaginas.value = res.totalPaginas
      consulta.value = q
      diretores.value = dirs
      atores.value = [...atoresTmdb, ...atoresLocais]
      dubladores.value = dubs
      personagens.value = papeis
      if (dubs.length) pessoasStore.carregarVarios(dubs.map((d) => d.id)) // fotos do complemento local
      // guarda a busca nos recentes só se trouxe algo
      if (resposta.value || res.midias.length || atores.value.length || dubs.length || dirs.length || papeis.length) recentes.lembrarBusca(q)
      termos.value = termosDaBusca(buscarGeneros(q), palavras)
      termoSelecionado.value = null
      obrasTermo.value = []
      estado.value = 'pronto'
    } catch {
      if (meu === token) estado.value = 'erro'
    }
  }

  /* código/link de outro site: só o título dele (sem pessoas nem termos) */
  async function executarCodigo(q, codigo, meu) {
    try {
      const midias = await acharPorCodigo(codigo)
      if (meu !== token) return
      mostrarMidias(separarMidias(midias))
      pagina.value = 1
      totalPaginas.value = 1
      consulta.value = q
      diretores.value = []
      atores.value = []
      dubladores.value = []
      personagens.value = []
      resposta.value = null
      termos.value = []
      termoSelecionado.value = null
      obrasTermo.value = []
      estado.value = 'pronto'
    } catch {
      if (meu === token) estado.value = 'erro'
    }
  }

  const executarComAtraso = useDebounceFn(executar, ATRASO_DIGITANDO)

  /* para tudo o que estava em andamento; a resposta que ainda chegar é descartada */
  function parar() {
    executarComAtraso.cancel()
    token++
  }

  function aoDigitar() {
    const q = texto.value.trim()
    parar()
    if (q.length < MINIMO) {
      estado.value = 'inicio'
      return
    }
    executarComAtraso(q)
  }

  /* Enter / botão do teclado: busca na hora (mesmo com 1 letra) e fecha o teclado */
  function buscarAgora() {
    const q = texto.value.trim()
    executarComAtraso.cancel()
    if (q) executar(q)
    campo.value?.blur()
  }

  /* tocar numa busca recente: preenche o campo e busca na hora */
  function refazerBusca(termo) {
    texto.value = termo
    executar(termo)
  }

  function limpar() {
    parar()
    texto.value = ''
    filtro.value = 'todos'
    estado.value = 'inicio'
    filmes.value = []
    series.value = []
    diretores.value = []
    atores.value = []
    dubladores.value = []
    personagens.value = []
    resposta.value = null
    termos.value = []
    termoSelecionado.value = null
    campo.value?.focus()
  }

  async function carregarMais() {
    if (carregandoMais.value) return // a rolagem infinita pode pedir de novo antes de chegar
    carregandoMais.value = true
    const meu = token
    try {
      const res = await buscar(consulta.value, pagina.value + 1)
      if (meu !== token) return
      mostrarMidias(juntarPagina({ filmes: filmes.value, series: series.value }, res.midias))
      pagina.value++
    } catch {
      /* o botão continua lá para tentar de novo */
    } finally {
      carregandoMais.value = false
    }
  }

  /* gênero ou palavra-chave: os títulos dele aparecem logo abaixo dos termos */
  async function selecionarTermo(termo) {
    termoSelecionado.value = termo
    carregandoTermo.value = true
    try {
      obrasTermo.value = termo.tipo === 'genero' ? await obrasDoGenero(termo.id) : await obrasDaPalavraChave(termo.id)
    } catch {
      obrasTermo.value = []
    } finally {
      carregandoTermo.value = false
    }
  }

  onBeforeUnmount(parar)

  return {
    campo, texto, filtro, estado, consulta,
    filmes, series, pagina, totalPaginas, carregandoMais,
    diretores, atores, dubladores, termos, personagens, resposta,
    termoSelecionado, obrasTermo, carregandoTermo,
    aoDigitar, buscarAgora, refazerBusca, limpar, carregarMais, selecionarTermo,
  }
}
