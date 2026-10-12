/* Histórico de assistidos (filmes e séries) */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { entradaDe, chaveData } from '@/utils/midia'
import { aoFaltarEspaco } from '@/utils/armazenamento'
import { precisaCargaCompleta, semRemovidosLista, semRemovidosMapa, proximaMarca, comPendente, semPendente } from '@/utils/sincronia'
import {
  definirFilmeTrakt,
  definirEpisodioTrakt,
  definirEpisodiosTrakt,
} from '@/services/trakt'
import {
  firebaseConfigurado,
  obterUsuarioFirebase,
  garantirUsuarioFirebase,
  carregarDadosFirebase,
  carregarResetSincFirebase,
  salvarHistoricoFirebase,
  salvarHistoricoEmLoteFirebase,
  removerHistoricoFirebase,
  salvarEpisodioFirebase,
  removerEpisodioFirebase,
  limparColecaoFirebase,
} from '@/services/firebase'

export const useHistoricoStore = defineStore('historico', () => {
  /*
    Cada item: entrada da mídia + { visto, quando, notaUsuario }
      visto: 'hoje' (assistiu hoje, pelo app) | 'antes' (já tinha visto)
    Obs.: no app antigo esse campo se chamava "tipo"; agora "tipo" é 'filme' | 'serie'.
  */
  // onError: se faltar espaço no navegador, libera o cache do TMDB e grava de novo
  const itens = useLocalStorage('mustwatch:historico', [], { onError: aoFaltarEspaco('mustwatch:historico', () => itens.value) })

  // Episódios são controlados separadamente do histórico de filmes/séries.
  // A chave inclui a série + temporada + episódio para evitar colisões de IDs.
  const episodiosVistos = useLocalStorage('mustwatch:episodios-vistos', {}, {
    onError: aoFaltarEspaco('mustwatch:episodios-vistos', () => episodiosVistos.value),
  })

  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null

  /*
   * Sincronização incremental (ver services/firebase/usuario.js e utils/sincronia.js):
   *   estadoSinc  { uid, marca, completoEm }: de onde continuar na próxima abertura
   *   pendentes   chaves alteradas aqui que não chegaram ao banco (sem rede, erro):
   *               sobem na próxima abertura e não são apagadas por lápides de outro aparelho
   */
  const estadoSinc = useLocalStorage('mustwatch:sinc-dados', null)
  // de qual conta são os dados daqui (marcador; a sincronia em si usa o estadoSinc)
  const uidAssociado = useLocalStorage('mustwatch:historico-uid', '')
  const pendentes = useLocalStorage('mustwatch:sinc-pendentes', { historico: [], episodios: [] })
  const marcarPendente = (tipo, chave) => {
    pendentes.value = { ...pendentes.value, [tipo]: comPendente(pendentes.value?.[tipo] || [], chave) }
  }
  const limparPendente = (tipo, chave) => {
    if (!(pendentes.value?.[tipo] || []).includes(chave)) return
    pendentes.value = { ...pendentes.value, [tipo]: semPendente(pendentes.value[tipo], chave) }
  }

  // busca do banco: completa ou só o que mudou desde a última vez
  async function buscarRemoto(uid) {
    const resetEm = await carregarResetSincFirebase(uid).catch(() => 0)
    const completa = precisaCargaCompleta(estadoSinc.value, uid, resetEm)
    // o histórico foi apagado inteiro em outro aparelho: a cópia daqui também vai embora
    const apagadoEmOutroLugar = estadoSinc.value?.uid === uid && resetEm > Number(estadoSinc.value?.completoEm || 0)
    const remoto = await carregarDadosFirebase(uid, completa ? {} : { desde: estadoSinc.value.marca })
    return { remoto, completa, apagadoEmOutroLugar }
  }
  function registrarSinc(uid, remoto, completa) {
    const anterior = estadoSinc.value?.uid === uid ? estadoSinc.value : null
    estadoSinc.value = {
      uid,
      marca: proximaMarca(completa ? 0 : anterior?.marca, remoto.marca),
      completoEm: completa ? Date.now() : Number(anterior?.completoEm || Date.now()),
    }
  }
  // aplica o que veio do banco no aparelho (lápides tiram; o resto mescla)
  function aplicarRemoto(localHistorico, localEpisodios, remoto) {
    const pend = pendentes.value || { historico: [], episodios: [] }
    const historicoBase = semRemovidosLista(localHistorico, remoto.removidos?.historico, pend.historico)
    const episodiosBase = semRemovidosMapa(localEpisodios, remoto.removidos?.episodios, pend.episodios)
    itens.value = mesclarHistorico(historicoBase, remoto.historico)
    episodiosVistos.value = mesclarEpisodios(episodiosBase, remoto.episodiosVistos)
    return { historicoBase, episodiosBase }
  }
  // sobe o que ficou pendente (gravação que falhou antes)
  async function subirPendentes(uid) {
    const pend = pendentes.value || { historico: [], episodios: [] }
    const porChave = new Map(itens.value.map((i) => [i.chave, i]))
    for (const chave of [...(pend.historico || [])]) {
      try {
        const item = porChave.get(chave)
        if (item) await salvarHistoricoFirebase(uid, item)
        else await removerHistoricoFirebase(uid, chave)
        limparPendente('historico', chave)
      } catch { /* tenta de novo na próxima abertura */ }
    }
    for (const chave of [...(pend.episodios || [])]) {
      try {
        const quando = episodiosVistos.value[chave]
        if (quando) await salvarEpisodioFirebase(uid, chave, quando)
        else await removerEpisodioFirebase(uid, chave)
        limparPendente('episodios', chave)
      } catch { /* tenta de novo na próxima abertura */ }
    }
  }

  const chaveEpisodio = (serieChave, temporada, episodio) =>
    `${serieChave}:s${temporada}e${episodio}`

  const episodioVisto = (serieChave, temporada, episodio) =>
    Boolean(episodiosVistos.value[chaveEpisodio(serieChave, temporada, episodio)])

  // Para histórico sincronizado com o Trakt, a data de ordenação é o último
  // momento em que o título foi assistido. `atualizadoEm` é apenas a data de
  // alteração do documento e não representa a ordem de visualização.
  // Usa a MAIOR data entre o Trakt (`ultimaAssistidaEm`) e o app (`quando`):
  // um filme marcado hoje pelo app ainda guarda a data antiga do Trakt até a
  // próxima sincronização, e com "||" a data antiga vencia.
  const carimboHistorico = (item) =>
    Math.max(Number(item?.ultimaAssistidaEm || 0), Number(item?.quando || 0)) ||
    Number(item?.adicionado || 0) ||
    Number(item?.atualizadoEm || 0)

  function mesclarHistorico(local, remoto) {
    const mapa = new Map()

    // O documento remoto (Firestore) é a fonte persistida principal. Quando
    // ele veio do Trakt, seus metadados de visualização devem prevalecer sobre
    // uma cópia antiga no localStorage. Preservamos apenas dados locais que o
    // Trakt não conhece (ex.: nota do usuário / ação manual).
    for (const item of remoto || []) {
      if (item?.chave) mapa.set(item.chave, { ...item })
    }

    for (const item of local || []) {
      if (!item?.chave) continue
      const remotoItem = mapa.get(item.chave)
      if (!remotoItem) {
        mapa.set(item.chave, { ...item })
        continue
      }

      mapa.set(item.chave, {
        ...item,
        ...remotoItem,
        // O Trakt/Firestore pode não carregar campos exclusivamente locais.
        notaUsuario: item.notaUsuario ?? remotoItem.notaUsuario ?? null,
        visto: item.visto ?? remotoItem.visto ?? null,
        poster: remotoItem.poster || item.poster || null,
        fundo: remotoItem.fundo || item.fundo || null,
        quando: Math.max(
          Number(item.quando || 0),
          Number(remotoItem.quando || 0),
        ) || null,
        ultimaAssistidaEm: Math.max(
          Number(item.ultimaAssistidaEm || 0),
          Number(remotoItem.ultimaAssistidaEm || 0),
        ) || null,
        atualizadoEm: Math.max(
          Number(item.atualizadoEm || 0),
          Number(remotoItem.atualizadoEm || 0),
        ) || null,
      })
    }

    return [...mapa.values()].sort(
      (a, b) => carimboHistorico(b) - carimboHistorico(a),
    )
  }

  function mesclarEpisodios(local, remoto) {
    const resultado = { ...(remoto || {}) }

    for (const [chave, valor] of Object.entries(local || {})) {
      const localQuando = Number(valor?.quando || valor || 0)
      const remotoQuando = Number(resultado[chave]?.quando || resultado[chave] || 0)
      if (localQuando >= remotoQuando) resultado[chave] = localQuando
    }

    return resultado
  }

  /* Só é chamado para GRAVAR: é aqui que nasce a conta de visitante de quem ainda
     não tinha nenhuma (ver services/firebase/base.js). Quem só navega não passa por aqui. */
  /* Ao ABRIR o app: devolve o uid de quem já tem conta, ou null para quem está só
     olhando (aí não há nada a sincronizar e nenhuma leitura acontece). */
  async function uidExistente() {
    if (!firebaseConfigurado) return null
    if (firebaseUid) return firebaseUid
    try {
      const usuario = await obterUsuarioFirebase()
      firebaseUid = usuario?.uid || null
      if (firebaseUid) uidAssociado.value = firebaseUid
      return firebaseUid
    } catch (erro) {
      console.error('[Must Watch] Falha ao ler a sessão do Firebase:', erro)
      return null
    }
  }

  async function uidParaGravar() {
    if (!firebaseConfigurado) return null
    if (firebaseUid) return firebaseUid

    try {
      const usuario = await garantirUsuarioFirebase()
      firebaseUid = usuario?.uid || null
      if (firebaseUid) uidAssociado.value = firebaseUid
      return firebaseUid
    } catch (erro) {
      console.error('[Must Watch] Falha ao autenticar no Firebase:', erro)
      return null
    }
  }

  async function persistirHistorico(item) {
    const uid = await uidParaGravar()
    if (!uid) { marcarPendente('historico', item.chave); return }

    try {
      await salvarHistoricoFirebase(uid, item)
      limparPendente('historico', item.chave)
    } catch (erro) {
      marcarPendente('historico', item.chave)
      console.error('[Must Watch] Falha ao salvar histórico no Firestore:', erro)
    }
  }

  /* guarda o pôster buscado no TMDB (itens vindos do Trakt chegam sem imagem) */
  function completarPoster(chave, poster) {
    if (!chave || !poster) return
    let alterado = null
    itens.value = itens.value.map((item) => {
      if (item.chave !== chave || item.poster) return item
      alterado = { ...item, poster }
      return alterado
    })
    if (alterado) void persistirHistorico(alterado)
  }

  /*
   * Guarda as imagens de uma vez: o pôster (2:3, das grades) e o fundo (16:9, das faixas).
   * Os dois juntos porque vêm da mesma consulta ao TMDB — guardar só um obrigava a consultar
   * de novo depois, e o card acabava caindo no pôster num espaço que é de cena.
   */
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
    if (alterado) void persistirHistorico(alterado)
  }

  async function persistirEpisodio(chave, quando) {
    const uid = await uidParaGravar()
    if (!uid) { marcarPendente('episodios', chave); return }

    try {
      await salvarEpisodioFirebase(uid, chave, quando)
      limparPendente('episodios', chave)
    } catch (erro) {
      marcarPendente('episodios', chave)
      console.error('[Must Watch] Falha ao salvar episódio no Firestore:', erro)
    }
  }

  async function removerEpisodioFirebaseSeguro(chave) {
    const uid = await uidParaGravar()
    if (!uid) { marcarPendente('episodios', chave); return }

    try {
      await removerEpisodioFirebase(uid, chave)
      limparPendente('episodios', chave)
    } catch (erro) {
      marcarPendente('episodios', chave)
      console.error('[Must Watch] Falha ao remover episódio do Firestore:', erro)
    }
  }

  async function recarregarFirebase() {
    if (!firebaseConfigurado) return false
    const uid = await uidParaGravar()
    if (!uid) return false

    try {
      // depois da sincronização do Trakt: só o que mudou (o Trakt grava com `sinc`)
      const { remoto, completa } = await buscarRemoto(uid)
      aplicarRemoto(itens.value, episodiosVistos.value, remoto)
      registrarSinc(uid, remoto, completa)
      return true
    } catch (erro) {
      console.error('[Must Watch] Falha ao recarregar os dados do Firebase:', erro)
      return false
    }
  }

  async function inicializarFirebase(forcar = false) {
    if (forcar) {
      firebaseInicializado = false
      inicializando = null
      firebaseUid = null
    }
    if (firebaseInicializado) return
    if (inicializando) return inicializando

    inicializando = (async () => {
      if (!firebaseConfigurado) {
        console.warn('[Must Watch] Firebase não está configurado. Usando somente localStorage.')
        firebaseInicializado = true
        return
      }

      try {
        const uid = await uidExistente()
        if (!uid) {
        /* Saiu da conta: sem sessão, mas havia uma antes. Limpa o aparelho para não
           deixar os dados de quem saiu à mostra (era o que acontecia antes, quando sair
           criava uma conta de visitante nova e isso contava como "mudou de conta"). */
          if (uidAssociado.value || estadoSinc.value?.uid) {
            itens.value = []
            episodiosVistos.value = {}
            estadoSinc.value = null
            pendentes.value = { historico: [], episodios: [] }
            uidAssociado.value = ''
          }
          return
        }

        // Guarda o estado local antes da mesclagem para sincronizar apenas o
        // que realmente mudou. Regravar todo o histórico em cada abertura do
        // app gera uma escrita Firestore por item sem necessidade.
        const { remoto, completa, apagadoEmOutroLugar } = await buscarRemoto(uid)
        const localHistoricoBruto = apagadoEmOutroLugar ? [] : itens.value.map((item) => ({ ...item }))
        const localEpisodiosBruto = { ...episodiosVistos.value }
        const { historicoBase: localHistorico, episodiosBase: localEpisodios } = aplicarRemoto(localHistoricoBruto, localEpisodiosBruto, remoto)
        registrarSinc(uid, remoto, completa)

        // incremental: o banco já tem tudo o que foi gravado daqui, menos os pendentes
        if (!completa) {
          await subirPendentes(uid)
          return
        }

        const remotoPorChave = new Map(
          (remoto.historico || []).filter((item) => item?.chave).map((item) => [item.chave, item]),
        )
        const historicoParaSincronizar = localHistorico.filter((item) => {
          if (!item?.chave) return false
          const remotoItem = remotoPorChave.get(item.chave)
          if (!remotoItem) return true

          return (
            Number(item.atualizadoEm || 0) > Number(remotoItem.atualizadoEm || 0) ||
            Number(item.quando || 0) > Number(remotoItem.quando || 0) ||
            Number(item.ultimaAssistidaEm || 0) > Number(remotoItem.ultimaAssistidaEm || 0) ||
            (item.notaUsuario ?? null) !== (remotoItem.notaUsuario ?? null) ||
            (item.poster || null) !== (remotoItem.poster || null) ||
            (item.fundo || null) !== (remotoItem.fundo || null)
          )
        })

        const episodiosParaSincronizar = Object.entries(localEpisodios).filter(([chave, quando]) => {
          const remotoQuando = Number(remoto.episodiosVistos?.[chave] || 0)
          return Number(quando || 0) > remotoQuando
        })

        await Promise.all([
          ...historicoParaSincronizar.map((item) => salvarHistoricoFirebase(uid, item)),
          ...episodiosParaSincronizar.map(([chave, quando]) =>
            salvarEpisodioFirebase(uid, chave, quando),
          ),
        ])
        await subirPendentes(uid)
      } catch (erro) {
        console.error('[Must Watch] Falha ao sincronizar com o Firebase:', erro)
      } finally {
        firebaseInicializado = true
      }
    })()

    await inicializando
  }

  const temEpisodiosDaSerie = (serieChave) =>
    Object.keys(episodiosVistos.value).some((chave) => chave.startsWith(`${serieChave}:s`))

  function sincronizarSeriePorEpisodio(midia) {
    if (!midia?.chave || midia.tipo !== 'serie') return

    const existente = itens.value.find((item) => item.chave === midia.chave)
    // Se o usuário já colocou a série manualmente em Assistidos, preservamos
    // esse registro em vez de convertê-lo em um item automático de episódio.
    if (existente && existente.origem !== 'episodio') return

    marcar(midia, 'hoje', existente?.notaUsuario ?? null, 'episodio')
  }

  function marcarEpisodio(serieChave, temporada, episodio, midia = null) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    const quando = Date.now()
    episodiosVistos.value = {
      ...episodiosVistos.value,
      [chave]: quando,
    }
    void persistirEpisodio(chave, quando)
    void definirEpisodioTrakt(
      Number(String(serieChave).split(':')[1]),
      temporada,
      episodio,
      true,
      quando,
    ).catch(() => {})
    sincronizarSeriePorEpisodio(midia)
  }

  function desmarcarEpisodio(serieChave, temporada, episodio) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    if (!episodiosVistos.value[chave]) return
    const copia = { ...episodiosVistos.value }
    delete copia[chave]
    episodiosVistos.value = copia
    void removerEpisodioFirebaseSeguro(chave)
    void definirEpisodioTrakt(
      Number(String(serieChave).split(':')[1]),
      temporada,
      episodio,
      false,
    ).catch(() => {})

    // Se a série foi adicionada aos Assistidos somente por causa dos episódios,
    // removemos o título quando o último episódio visto também é desmarcado.
    const itemSerie = itens.value.find((item) => item.chave === serieChave)
    if (itemSerie?.origem === 'episodio' && !temEpisodiosDaSerie(serieChave)) {
      desmarcar(serieChave)
    }
  }

  function alternarEpisodio(serieChave, temporada, episodio, midia = null) {
    if (episodioVisto(serieChave, temporada, episodio)) {
      desmarcarEpisodio(serieChave, temporada, episodio)
      return false
    }
    marcarEpisodio(serieChave, temporada, episodio, midia)
    return true
  }

  async function alternarTemporada(serieChave, temporada, episodios, midia = null, todosMarcados = false) {
    const numeros = Array.from(new Set((episodios || []).map((episodio) =>
      Number(typeof episodio === 'object' ? episodio.numero : episodio),
    ).filter(Boolean)))
    if (!serieChave || !temporada || !numeros.length) return false

    const quando = Date.now()
    const chaves = numeros.map((numero) => chaveEpisodio(serieChave, temporada, numero))

    if (todosMarcados) {
      const copia = { ...episodiosVistos.value }
      chaves.forEach((chave) => { delete copia[chave] })
      episodiosVistos.value = copia
      await Promise.all(chaves.map((chave) => removerEpisodioFirebaseSeguro(chave)))
      try {
        await definirEpisodiosTrakt(
          Number(String(serieChave).split(':')[1]),
          temporada,
          numeros,
          false,
        )
      } catch (erro) {
        console.error('[Must Watch] Falha ao desmarcar a temporada no Trakt:', erro)
      }

      const itemSerie = itens.value.find((item) => item.chave === serieChave)
      if (itemSerie?.origem === 'episodio' && !temEpisodiosDaSerie(serieChave)) {
        desmarcar(serieChave)
      }
      return false
    }

    episodiosVistos.value = {
      ...episodiosVistos.value,
      ...Object.fromEntries(chaves.map((chave) => [chave, quando])),
    }
    await Promise.all(chaves.map((chave) => persistirEpisodio(chave, quando)))
    try {
      await definirEpisodiosTrakt(
        Number(String(serieChave).split(':')[1]),
        temporada,
        numeros,
        true,
        quando,
      )
    } catch (erro) {
      console.error('[Must Watch] Falha ao marcar a temporada no Trakt:', erro)
    }
    sincronizarSeriePorEpisodio(midia)
    return true
  }

  const porChave = computed(() => new Map(itens.value.map((i) => [i.chave, i])))
  const total = computed(() => itens.value.length)

  const comoAssistiu = (chave) => porChave.value.get(chave)?.visto ?? null
  const jaAssistiu = (chave) => porChave.value.has(chave)
  const episodiosDaSerie = (serieChave) =>
    Object.keys(episodiosVistos.value).filter((chave) => chave.startsWith(`${serieChave}:s`)).length

  function marcar(midia, visto, notaUsuario = null, origem = 'manual') {
    const agora = Date.now()
    const resto = itens.value.filter((i) => i.chave !== midia.chave)
    const item = {
      ...entradaDe(midia),
      visto,
      quando: visto === 'hoje' ? agora : null,
      notaUsuario,
      origem,
      atualizadoEm: agora,
    }

    itens.value = [item, ...resto]
    void persistirHistorico(item)
    if (midia.tipo === 'filme') {
      void definirFilmeTrakt(Number(midia.id), true).catch(() => {})
    }
  }

  /*
   * Importação (Letterboxd): acrescenta os novos e troca os completados, reordena pela data
   * (como a sincronia faz) e grava tudo em lote. Não avisa o Trakt: são filmes antigos, e um
   * pedido por filme estouraria o limite deles. Sem conta ou sem rede, sobem na próxima abertura.
   */
  async function importarItens(lista) {
    if (!lista?.length) return
    const porChave = new Map(lista.map((i) => [i.chave, i]))
    itens.value = [...itens.value.filter((i) => !porChave.has(i.chave)), ...porChave.values()]
      .sort((a, b) => carimboHistorico(b) - carimboHistorico(a))
    const chaves = [...porChave.keys()]
    const marcarTodos = () => {
      pendentes.value = { ...pendentes.value, historico: chaves.reduce(comPendente, pendentes.value?.historico || []) }
    }
    const uid = await uidParaGravar()
    if (!uid) { marcarTodos(); return }
    try {
      await salvarHistoricoEmLoteFirebase(uid, [...porChave.values()])
    } catch (erro) {
      marcarTodos()
      console.error('[Must Watch] Falha ao salvar a importação no Firestore:', erro)
    }
  }

  function desmarcar(chave) {
    const item = itens.value.find((i) => i.chave === chave)
    itens.value = itens.value.filter((i) => i.chave !== chave)

    if (item?.tipo === 'filme') {
      void definirFilmeTrakt(Number(item.id), false).catch(() => {})
    }

    void (async () => {
      const uid = await uidParaGravar()
      if (!uid) { marcarPendente('historico', chave); return }
      try {
        await removerHistoricoFirebase(uid, chave)
        limparPendente('historico', chave)
      } catch (erro) {
        marcarPendente('historico', chave)
        console.error('[Must Watch] Falha ao remover histórico do Firestore:', erro)
      }
    })()
  }

  function limpar() {
    itens.value = []

    void (async () => {
      const uid = await uidParaGravar()
      if (!uid) return
      try {
        await limparColecaoFirebase(uid, 'historico')
      } catch (erro) {
        console.error('[Must Watch] Falha ao limpar histórico no Firestore:', erro)
      }
    })()
  }

  /* ── estatísticas ── */
  const generoFavorito = computed(() => {
    const contagem = {}
    itens.value.forEach((i) => {
      if (i.genero) contagem[i.genero] = (contagem[i.genero] || 0) + 1
    })
    return Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  })
  const notaMedia = computed(() => {
    const notas = itens.value.map((i) => parseFloat(i.nota)).filter((n) => !isNaN(n))
    return notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : null
  })
  /* dias seguidos assistindo algo pelo app (vale se assistiu hoje ou ontem) */
  const sequencia = computed(() => {
    const dias = new Set(
      itens.value
        .filter((i) => i.visto === 'hoje' && i.quando)
        .map((i) => chaveData(new Date(i.quando))),
    )
    if (!dias.size) return 0
    const cursor = new Date()
    if (!dias.has(chaveData(cursor))) {
      cursor.setDate(cursor.getDate() - 1)
      if (!dias.has(chaveData(cursor))) return 0
    }
    let seq = 0
    while (dias.has(chaveData(cursor))) {
      seq++
      cursor.setDate(cursor.getDate() - 1)
    }
    return seq
  })

  return {
    itens,
    total,
    comoAssistiu,
    jaAssistiu,
    marcar,
    importarItens,
    desmarcar,
    limpar,
    generoFavorito,
    notaMedia,
    sequencia,
    episodiosVistos,
    episodioVisto,
    episodiosDaSerie,
    marcarEpisodio,
    desmarcarEpisodio,
    alternarEpisodio,
    alternarTemporada,
    completarPoster,
    completarImagens,
    inicializarFirebase,
    recarregarFirebase,
    resetarSessaoFirebase: () => {
      firebaseUid = null
      firebaseInicializado = false
      inicializando = null
    },
  }
})
