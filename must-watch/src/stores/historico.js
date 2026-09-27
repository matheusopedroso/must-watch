/* Histórico de assistidos (filmes e séries) */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { entradaDe, chaveData } from '@/utils/midia'
import {
  firebaseConfigurado,
  obterUsuarioFirebase,
  carregarDadosFirebase,
  salvarHistoricoFirebase,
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
  const itens = useLocalStorage('mustwatch:historico', [])

  // Episódios são controlados separadamente do histórico de filmes/séries.
  // A chave inclui a série + temporada + episódio para evitar colisões de IDs.
  const episodiosVistos = useLocalStorage('mustwatch:episodios-vistos', {})

  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null

  const chaveEpisodio = (serieChave, temporada, episodio) =>
    `${serieChave}:s${temporada}e${episodio}`

  const episodioVisto = (serieChave, temporada, episodio) =>
    Boolean(episodiosVistos.value[chaveEpisodio(serieChave, temporada, episodio)])

  const carimboHistorico = (item) =>
    Number(item?.atualizadoEm || item?.quando || item?.adicionado || 0)

  function mesclarHistorico(local, remoto) {
    const mapa = new Map()

    for (const item of remoto || []) {
      if (item?.chave) mapa.set(item.chave, item)
    }

    for (const item of local || []) {
      if (!item?.chave) continue
      const anterior = mapa.get(item.chave)
      if (!anterior || carimboHistorico(item) >= carimboHistorico(anterior)) {
        mapa.set(item.chave, item)
      }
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

  async function garantirUsuarioFirebase() {
    if (!firebaseConfigurado) return null
    if (firebaseUid) return firebaseUid

    try {
      const usuario = await obterUsuarioFirebase()
      firebaseUid = usuario?.uid || null
      return firebaseUid
    } catch (erro) {
      console.error('[Must Watch] Falha ao autenticar no Firebase:', erro)
      return null
    }
  }

  async function persistirHistorico(item) {
    const uid = await garantirUsuarioFirebase()
    if (!uid) return

    try {
      await salvarHistoricoFirebase(uid, item)
    } catch (erro) {
      console.error('[Must Watch] Falha ao salvar histórico no Firestore:', erro)
    }
  }

  async function persistirEpisodio(chave, quando) {
    const uid = await garantirUsuarioFirebase()
    if (!uid) return

    try {
      await salvarEpisodioFirebase(uid, chave, quando)
    } catch (erro) {
      console.error('[Must Watch] Falha ao salvar episódio no Firestore:', erro)
    }
  }

  async function removerEpisodioFirebaseSeguro(chave) {
    const uid = await garantirUsuarioFirebase()
    if (!uid) return

    try {
      await removerEpisodioFirebase(uid, chave)
    } catch (erro) {
      console.error('[Must Watch] Falha ao remover episódio do Firestore:', erro)
    }
  }

  async function recarregarFirebase() {
    const uid = await garantirUsuarioFirebase()
    if (!uid) return false

    try {
      const remoto = await carregarDadosFirebase(uid)
      const historicoMesclado = mesclarHistorico(itens.value, remoto.historico)
      const episodiosMesclados = mesclarEpisodios(
        episodiosVistos.value,
        remoto.episodiosVistos,
      )

      itens.value = historicoMesclado
      episodiosVistos.value = episodiosMesclados
      return true
    } catch (erro) {
      console.error('[Must Watch] Falha ao recarregar dados do Firebase:', erro)
      return false
    }
  }

  async function inicializarFirebase() {
    if (firebaseInicializado) return
    if (inicializando) return inicializando

    inicializando = (async () => {
      if (!firebaseConfigurado) {
        console.warn('[Must Watch] Firebase não está configurado. Usando somente localStorage.')
        firebaseInicializado = true
        return
      }

      try {
        const uid = await garantirUsuarioFirebase()
        if (!uid) return

        const remoto = await carregarDadosFirebase(uid)
        const historicoMesclado = mesclarHistorico(itens.value, remoto.historico)
        const episodiosMesclados = mesclarEpisodios(
          episodiosVistos.value,
          remoto.episodiosVistos,
        )

        itens.value = historicoMesclado
        episodiosVistos.value = episodiosMesclados

        // Migra o que já estava no localStorage e garante que o estado mesclado
        // fique persistido no Firestore para este usuário.
        await Promise.all([
          ...historicoMesclado.map((item) => salvarHistoricoFirebase(uid, item)),
          ...Object.entries(episodiosMesclados).map(([chave, quando]) =>
            salvarEpisodioFirebase(uid, chave, quando),
          ),
        ])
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
    sincronizarSeriePorEpisodio(midia)
  }

  function desmarcarEpisodio(serieChave, temporada, episodio) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    if (!episodiosVistos.value[chave]) return
    const copia = { ...episodiosVistos.value }
    delete copia[chave]
    episodiosVistos.value = copia
    void removerEpisodioFirebaseSeguro(chave)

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
  }

  function desmarcar(chave) {
    itens.value = itens.value.filter((i) => i.chave !== chave)

    void (async () => {
      const uid = await garantirUsuarioFirebase()
      if (!uid) return
      try {
        await removerHistoricoFirebase(uid, chave)
      } catch (erro) {
        console.error('[Must Watch] Falha ao remover histórico do Firestore:', erro)
      }
    })()
  }

  function limpar() {
    itens.value = []

    void (async () => {
      const uid = await garantirUsuarioFirebase()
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
    inicializarFirebase,
    recarregarFirebase,
  }
})
