/*
 * Histórico de assistidos (filmes e séries) e episódios vistos. A store guarda no aparelho e
 * faz as ações do dia a dia (marcar, desmarcar, episódios, temporada, importar); quem fala com
 * o Firestore é stores/sincroniaHistorico.js, e as regras puras ficam em utils/historico.js.
 * Filmes e episódios também vão para o Trakt (services/trakt.js), quando conectado.
 */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { aoFaltarEspaco } from '@/utils/armazenamento'
import {
  carimboHistorico, chaveEpisodio, episodiosDaSerieEm, generoFavoritoDe, idDaSerie, itemMarcado, notaMediaDe,
  numerosDosEpisodios, sequenciaDeDias,
} from '@/utils/historico'
import { reacaoValida } from '@/utils/reacoes'
import { comRevisao, semRevisao, trocarUltimaVez } from '@/utils/revisoes'
import { definirFilmeTrakt, definirEpisodioTrakt, definirEpisodiosTrakt } from '@/services/trakt'
import { criarSincroniaHistorico } from '@/stores/sincroniaHistorico'
import { useListasStore } from '@/stores/listas'

export const useHistoricoStore = defineStore('historico', () => {
  // onError: se faltar espaço no navegador, libera o cache do TMDB e grava de novo
  const itens = useLocalStorage('mustwatch:historico', [], { onError: aoFaltarEspaco('mustwatch:historico', () => itens.value) })
  // episódios ficam à parte: 'serie:1399:s1e3' → quando (a chave evita colisão de ids)
  const episodiosVistos = useLocalStorage('mustwatch:episodios-vistos', {}, {
    onError: aoFaltarEspaco('mustwatch:episodios-vistos', () => episodiosVistos.value),
  })

  // a reação a cada episódio visto ('serie:1399:s1e3' → 'amei' | … | null enquanto a tirada não sobe)
  const reacoes = useLocalStorage('mustwatch:reacoes-episodios', {})

  const sinc = criarSincroniaHistorico({ itens, episodiosVistos, reacoes })

  /* ── consultar ──────────────────────────────────────────────────────────────── */

  const porChave = computed(() => new Map(itens.value.map((i) => [i.chave, i])))
  const total = computed(() => itens.value.length)
  const comoAssistiu = (chave) => porChave.value.get(chave)?.visto ?? null
  const jaAssistiu = (chave) => porChave.value.has(chave)
  // a série foi marcada como vista à mão ou importada (não só por ter visto episódios): já viu tudo.
  // Registro antigo, sem a origem: não dá para saber — conta como não (o escudo de spoiler fica)
  const serieMarcadaAMao = (chave) => { const origem = porChave.value.get(chave)?.origem; return Boolean(origem) && origem !== 'episodio' }

  const episodioVisto = (serieChave, temporada, episodio) =>
    Boolean(episodiosVistos.value[chaveEpisodio(serieChave, temporada, episodio)])
  const episodiosDaSerie = (serieChave) => episodiosDaSerieEm(episodiosVistos.value, serieChave).length
  const temEpisodiosDaSerie = (serieChave) => episodiosDaSerie(serieChave) > 0
  const reacaoDoEpisodio = (serieChave, temporada, episodio) =>
    reacaoValida(reacoes.value[chaveEpisodio(serieChave, temporada, episodio)])

  /*
   * Reagir ao episódio (utils/reacoes.js): marca como visto se ainda não estava; a mesma reação
   * de novo tira. Vai no documento do episódio (a mesma gravação de marcar como visto).
   */
  function reagirEpisodio(serieChave, temporada, episodio, id, midia = null) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    const atual = reacaoValida(reacoes.value[chave])
    const nova = id && id !== atual ? reacaoValida(id) : null
    reacoes.value = { ...reacoes.value, [chave]: nova }
    if (!episodiosVistos.value[chave]) marcarEpisodio(serieChave, temporada, episodio, midia)
    else void sinc.salvarEpisodio(chave, episodiosVistos.value[chave])
    return nova
  }

  /* ── títulos ────────────────────────────────────────────────────────────────── */

  function marcar(midia, visto, notaUsuario = null, origem = 'manual') {
    const item = itemMarcado(midia, visto, notaUsuario, origem)
    itens.value = [item, ...itens.value.filter((i) => i.chave !== midia.chave)]
    void sinc.salvarItem(item)
    if (midia.tipo === 'filme') void definirFilmeTrakt(Number(midia.id), true).catch(() => {})
    // viu (você marcou, ou a série entrou pelo 1º episódio): sai do Quero ver; importação não mexe
    if (origem === 'manual' || origem === 'episodio') sairDoQueroVer(midia)
  }

  /*
   * O título visto sai do Quero ver, com "Desfazer" (volta no mesmo lugar). Quem marcou já avisa
   * ("Salvo em Assistidos ✓") logo depois desta chamada: o aviso daqui espera esse e soma a ele,
   * em vez de um apagar o outro.
   */
  function sairDoQueroVer(midia) {
    const listas = useListasStore()
    const saiu = listas.tirarDoQueroVer(midia.chave)
    if (!saiu) return
    // a loja do aviso puxa o roteador: só vem quando precisa (e já depois do aviso de quem marcou)
    import('@/stores/ui').then(({ useUiStore }) => {
      const ui = useUiStore()
      const antes = ui.avisoVisivel && ui.aviso ? ui.aviso : 'Salvo em Assistidos'
      ui.avisar(`${antes} · saiu do Quero ver`, { icone: ui.avisoIcone || 'ok', desfazer: () => listas.devolverAoQueroVer(saiu) })
    }).catch(() => {})
  }

  function desmarcar(chave) {
    const item = itens.value.find((i) => i.chave === chave)
    itens.value = itens.value.filter((i) => i.chave !== chave)
    if (item?.tipo === 'filme') void definirFilmeTrakt(Number(item.id), false).catch(() => {})
    void sinc.removerItem(chave)
  }

  function limpar() {
    itens.value = []
    void sinc.limparRemoto()
  }

  /*
   * Importação (Letterboxd): acrescenta os novos e troca os completados, reordena pela data
   * (como a sincronia faz) e grava tudo em lote. Não avisa o Trakt: são filmes antigos, e um
   * pedido por filme estouraria o limite deles. Sem conta ou sem rede, sobem na próxima abertura.
   */
  async function importarItens(lista) {
    if (!lista?.length) return
    const novos = new Map(lista.map((i) => [i.chave, i]))
    itens.value = [...itens.value.filter((i) => !novos.has(i.chave)), ...novos.values()]
      .sort((a, b) => carimboHistorico(b) - carimboHistorico(a))
    await sinc.salvarEmLote([...novos.values()])
  }

  /*
   * Episódios de uma importação (Netflix): { chave: quando }. O que já estava visto fica como está
   * (com a data de antes); o resto entra de uma vez e sobe em lotes. → quantos entraram
   */
  async function importarEpisodios(mapa = {}) {
    const novos = Object.entries(mapa).filter(([chave, quando]) => quando && !episodiosVistos.value[chave])
    if (!novos.length) return 0
    episodiosVistos.value = { ...episodiosVistos.value, ...Object.fromEntries(novos) }
    await sinc.salvarEpisodiosEmLote(novos)
    return novos.length
  }

  /* imagens buscadas no TMDB (itens do Trakt chegam sem): pôster das grades e fundo das faixas */
  function completarImagens(chave, { poster = null, fundo = null } = {}) {
    if (!chave || (!poster && !fundo)) return
    let alterado = null
    itens.value = itens.value.map((item) => {
      if (item.chave !== chave) return item
      const novo = { ...item }
      if (poster && !item.poster) novo.poster = poster
      if (fundo && !item.fundo) novo.fundo = fundo
      if (novo.poster === item.poster && novo.fundo === item.fundo) return item
      alterado = novo
      return novo
    })
    if (alterado) void sinc.salvarItem(alterado)
  }
  const completarPoster = (chave, poster) => completarImagens(chave, { poster })

  /* ── episódios ──────────────────────────────────────────────────────────────── */

  /* a série entra em Assistidos por causa do episódio (a não ser que você já a tenha posto à mão) */
  function sincronizarSeriePorEpisodio(midia) {
    if (!midia?.chave || midia.tipo !== 'serie') return
    const existente = porChave.value.get(midia.chave)
    if (existente && existente.origem !== 'episodio') return
    marcar(midia, 'hoje', existente?.notaUsuario ?? null, 'episodio')
  }
  /* ...e sai quando o último episódio visto é desmarcado */
  function tirarSerieSemEpisodios(serieChave) {
    if (porChave.value.get(serieChave)?.origem === 'episodio' && !temEpisodiosDaSerie(serieChave)) desmarcar(serieChave)
  }

  function marcarEpisodio(serieChave, temporada, episodio, midia = null) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    const quando = Date.now()
    episodiosVistos.value = { ...episodiosVistos.value, [chave]: quando }
    void sinc.salvarEpisodio(chave, quando)
    void definirEpisodioTrakt(idDaSerie(serieChave), temporada, episodio, true, quando).catch(() => {})
    sincronizarSeriePorEpisodio(midia)
  }

  /*
   * Corrige quando o episódio foi visto ("Visto em…", components/DataVisto.vue). Grava no banco
   * (com a reação, que fica); o Trakt não muda — lá a troca viraria uma segunda vez assistida.
   */
  function definirDataEpisodio(serieChave, temporada, episodio, quando) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    if (!episodiosVistos.value[chave] || !(Number(quando) > 0)) return false
    episodiosVistos.value = { ...episodiosVistos.value, [chave]: Number(quando) }
    void sinc.salvarEpisodio(chave, Number(quando), { corrigida: true })
    return true
  }

  /*
   * O mesmo para um filme (ou série marcada inteira): o dia em que viu. Quem viu "antes de usar o
   * app" e escolhe um dia passa a ter a data. O Trakt não muda (lá viraria uma segunda vez).
   */
  function definirDataTitulo(chave, quando) {
    const item = porChave.value.get(chave)
    if (!item || !(Number(quando) > 0)) return false
    const agora = Date.now()
    trocarItem({ ...trocarUltimaVez(item, quando), dataCorrigidaEm: agora, atualizadoEm: agora })
    return true
  }

  function trocarItem(novo) {
    itens.value = itens.value.map((i) => (i.chave === novo.chave ? novo : i)).sort((a, b) => carimboHistorico(b) - carimboHistorico(a))
    void sinc.salvarItem(novo)
  }

  /*
   * "Vi de novo" (filme): mais uma vez, com a data de agora (utils/revisoes.js) → a função que
   * desfaz. O Trakt recebe a vez nova só depois do tempo do Desfazer: lá, desfazer apagaria todas.
   */
  const traktPendente = new Map()
  function viDeNovo(chave) {
    const item = porChave.value.get(chave)
    if (!item) return null
    const agora = Date.now()
    trocarItem(comRevisao(item, agora))
    if (item.tipo === 'filme') traktPendente.set(chave, setTimeout(() => { traktPendente.delete(chave); void definirFilmeTrakt(Number(item.id), true).catch(() => {}) }, 8000))
    return () => {
      clearTimeout(traktPendente.get(chave))
      traktPendente.delete(chave)
      const atual = porChave.value.get(chave)
      if (atual) trocarItem(semRevisao(atual, agora))
    }
  }

  function desmarcarEpisodio(serieChave, temporada, episodio) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    if (!episodiosVistos.value[chave]) return
    const copia = { ...episodiosVistos.value }
    delete copia[chave]
    episodiosVistos.value = copia
    if (chave in reacoes.value) {
      const semReacao = { ...reacoes.value }
      delete semReacao[chave]
      reacoes.value = semReacao
    }
    void sinc.removerEpisodio(chave)
    void definirEpisodioTrakt(idDaSerie(serieChave), temporada, episodio, false).catch(() => {})
    tirarSerieSemEpisodios(serieChave)
  }

  function alternarEpisodio(serieChave, temporada, episodio, midia = null) {
    if (episodioVisto(serieChave, temporada, episodio)) {
      desmarcarEpisodio(serieChave, temporada, episodio)
      return false
    }
    marcarEpisodio(serieChave, temporada, episodio, midia)
    return true
  }

  /* a temporada inteira: marca todos, ou desmarca todos quando já estavam marcados */
  async function alternarTemporada(serieChave, temporada, episodios, midia = null, todosMarcados = false) {
    const numeros = numerosDosEpisodios(episodios)
    if (!serieChave || !temporada || !numeros.length) return false
    const quando = Date.now()
    const chaves = numeros.map((numero) => chaveEpisodio(serieChave, temporada, numero))
    const marcar = !todosMarcados

    if (marcar) {
      episodiosVistos.value = { ...episodiosVistos.value, ...Object.fromEntries(chaves.map((chave) => [chave, quando])) }
      await Promise.all(chaves.map((chave) => sinc.salvarEpisodio(chave, quando)))
    } else {
      const copia = { ...episodiosVistos.value }
      chaves.forEach((chave) => { delete copia[chave] })
      episodiosVistos.value = copia
      await Promise.all(chaves.map((chave) => sinc.removerEpisodio(chave)))
    }
    try {
      await definirEpisodiosTrakt(idDaSerie(serieChave), temporada, numeros, marcar, ...(marcar ? [quando] : []))
    } catch (erro) {
      console.error(`[Must Watch] Falha ao ${marcar ? 'marcar' : 'desmarcar'} a temporada no Trakt:`, erro)
    }
    if (marcar) sincronizarSeriePorEpisodio(midia)
    else tirarSerieSemEpisodios(serieChave)
    return marcar
  }

  /* ── estatísticas ───────────────────────────────────────────────────────────── */

  const generoFavorito = computed(() => generoFavoritoDe(itens.value))
  const notaMedia = computed(() => notaMediaDe(itens.value))
  const sequencia = computed(() => sequenciaDeDias(itens.value))

  return {
    itens,
    total,
    comoAssistiu,
    jaAssistiu,
    serieMarcadaAMao,
    marcar,
    importarItens,
    importarEpisodios,
    desmarcar,
    limpar,
    generoFavorito,
    notaMedia,
    sequencia,
    episodiosVistos,
    episodioVisto,
    episodiosDaSerie,
    temEpisodiosDaSerie,
    reacoes,
    reacaoDoEpisodio,
    reagirEpisodio,
    marcarEpisodio,
    desmarcarEpisodio,
    definirDataEpisodio,
    definirDataTitulo,
    viDeNovo,
    alternarEpisodio,
    alternarTemporada,
    completarPoster,
    completarImagens,
    inicializarFirebase: sinc.inicializar,
    recarregarFirebase: sinc.recarregar,
    resetarSessaoFirebase: sinc.resetarSessao,
  }
})
