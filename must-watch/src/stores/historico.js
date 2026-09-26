/* Histórico de assistidos (filmes e séries) */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { entradaDe, chaveData } from '@/utils/midia'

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

  const chaveEpisodio = (serieChave, temporada, episodio) =>
    `${serieChave}:s${temporada}e${episodio}`

  const episodioVisto = (serieChave, temporada, episodio) =>
    Boolean(episodiosVistos.value[chaveEpisodio(serieChave, temporada, episodio)])

  function marcarEpisodio(serieChave, temporada, episodio) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    episodiosVistos.value = {
      ...episodiosVistos.value,
      [chave]: Date.now(),
    }
  }

  function desmarcarEpisodio(serieChave, temporada, episodio) {
    const chave = chaveEpisodio(serieChave, temporada, episodio)
    if (!episodiosVistos.value[chave]) return
    const copia = { ...episodiosVistos.value }
    delete copia[chave]
    episodiosVistos.value = copia
  }

  function alternarEpisodio(serieChave, temporada, episodio) {
    if (episodioVisto(serieChave, temporada, episodio)) {
      desmarcarEpisodio(serieChave, temporada, episodio)
      return false
    }
    marcarEpisodio(serieChave, temporada, episodio)
    return true
  }

  const porChave = computed(() => new Map(itens.value.map((i) => [i.chave, i])))
  const total = computed(() => itens.value.length)

  const comoAssistiu = (chave) => porChave.value.get(chave)?.visto ?? null
  const jaAssistiu = (chave) => porChave.value.has(chave)

  function marcar(midia, visto, notaUsuario = null) {
    const resto = itens.value.filter((i) => i.chave !== midia.chave)
    itens.value = [
      {
        ...entradaDe(midia),
        visto,
        quando: visto === 'hoje' ? Date.now() : null,
        notaUsuario,
      },
      ...resto,
    ]
  }
  function desmarcar(chave) {
    itens.value = itens.value.filter((i) => i.chave !== chave)
  }
  function limpar() {
    itens.value = []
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
    marcarEpisodio,
    desmarcarEpisodio,
    alternarEpisodio,
  }
})
