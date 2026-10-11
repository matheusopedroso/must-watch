import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import {
  iniciarConexaoTrakt,
  statusTrakt,
  sincronizarTrakt,
  desconectarTrakt,
} from '@/services/trakt'
import { useHistoricoStore } from '@/stores/historico'
import { useProgressoStore } from '@/stores/progresso'
import { eIndisponivel, esperaDoPlano, podeSincronizar, precisaRelerPlayback, proximaApos } from '@/utils/ritmoTrakt'

/*
 * Intervalo mínimo entre sincronizações automáticas, usado só até o servidor dizer o dele
 * (o botão "Sincronizar agora" ignora os dois). Quem manda é o plano, e a função devolve
 * `minutosEntreSincronizacoes` em toda resposta — antes o app não olhava para isso e, num
 * plano de 60 minutos, chamava a função doze vezes por hora para ouvir "ainda não".
 */
const CACHE_MINIMO_MS = 5 * 60 * 1000
// Depois de o Trakt recusar/estar fora do ar, espera este tempo antes de tentar sozinho de novo
const PAUSA_APOS_FALHA_MS = 30 * 60 * 1000

export const useTraktStore = defineStore('trakt', () => {
  const cache = useLocalStorage('mustwatch:trakt', {
    conectado: false,
    ultimaSincronizacao: null,
  })
  const carregando = ref(false)
  const sincronizando = ref(false)
  const erro = ref('')
  // Até quando as sincronizações automáticas ficam suspensas (Trakt indisponível)
  const pausadoAte = useLocalStorage('mustwatch:trakt-pausa', 0)
  // Quando o PLANO volta a permitir (o servidor diz; nada a ver com o Trakt estar fora do ar)
  const proximaPermitida = useLocalStorage('mustwatch:trakt-proxima', 0)
  // A assinatura do "parei no meio" que este aparelho já leu (ver assinaturaProgresso)
  const playbackLido = useLocalStorage('mustwatch:trakt-playback-assinatura', '')

  function eReautorizacao(e) {
    const code = String(e?.code || '').toUpperCase()
    const mensagem = String(e?.message || '').toLowerCase()
    // Só estes casos significam "a conta precisa ser conectada de novo".
    // Bloqueio temporário, limite de requisições ou Trakt fora do ar NÃO desconectam.
    return code.includes('UNAUTHENTICATED') || code === '401' || mensagem.includes('autorização do trakt expirou')
  }

  async function atualizarStatus() {
    try {
      const resultado = await statusTrakt()
      if (resultado?.precisaReconectar) {
        erro.value = 'A autorização do Trakt expirou. Conecte a conta novamente.'
      } else if (resultado?.conectado) {
        erro.value = ''
      }
      cache.value = {
        ...cache.value,
        conectado: Boolean(resultado?.conectado),
        ultimaSincronizacao: resultado?.ultimaSincronizacao || cache.value?.ultimaSincronizacao || null,
      }
      return cache.value.conectado
    } catch (e) {
      erro.value = e?.message || 'Não foi possível consultar o Trakt.'
      // Um erro transitório de rede/backend não deve apagar a conexão local.
      // Só marcamos como desconectado quando o backend exigir nova autorização.
      if (eReautorizacao(e)) {
        cache.value = { ...cache.value, conectado: false }
      }
      return Boolean(cache.value?.conectado)
    }
  }

  async function inicializar() {
    // O Firestore é a fonte de verdade. Isso também recupera a conexão em
    // um refresh da página quando o cache local foi perdido/inconsistente.
    return atualizarStatus()
  }

  async function conectar() {
    erro.value = ''
    carregando.value = true
    try {
      const resultado = await iniciarConexaoTrakt()
      if (!resultado?.url) throw new Error('O Trakt não retornou a URL de autorização.')
      window.location.assign(resultado.url)
      return true
    } catch (e) {
      erro.value = e?.message || 'Não foi possível iniciar a conexão com o Trakt.'
      return false
    } finally {
      carregando.value = false
    }
  }

  async function sincronizar({ forcar = false, silencioso = false } = {}) {
    if (!cache.value?.conectado || sincronizando.value) return false
    // os três relógios (plano, Trakt fora do ar, mínimo de sempre) em utils/ritmoTrakt.js
    if (!podeSincronizar({
      forcar,
      proximaPermitida: proximaPermitida.value,
      pausadoAte: pausadoAte.value,
      ultima: cache.value?.ultimaSincronizacao,
      minimo: CACHE_MINIMO_MS,
    })) return true

    sincronizando.value = true
    if (!silencioso) erro.value = ''

    try {
      const resultado = await sincronizarTrakt({ forcar })
      if (resultado?.conectado === false) {
        cache.value = { ...cache.value, conectado: false }
        return false
      }

      const quando = resultado?.ultimaSincronizacao || Date.now()
      cache.value = { ...cache.value, conectado: true, ultimaSincronizacao: quando }

      // de quanto em quanto tempo ESTE plano aceita: evita a próxima chamada recusada
      proximaPermitida.value = proximaApos(quando, resultado?.minutosEntreSincronizacoes)

      pausadoAte.value = 0
      // nada novo no Trakt (ou nada que mudou o banco): não relê o histórico
      if (!resultado?.semMudancas && resultado?.alteracoes !== 0) {
        const historico = useHistoricoStore()
        await historico.recarregarFirebase()
      }
      /*
       * O "parei no meio" só é relido quando a assinatura muda — inclusive quando quem mudou
       * foi outro aparelho, porque a comparação é com a última que ESTE aparelho leu.
       * Sem assinatura na resposta (função antiga no ar), relê como antes.
       */
      const assinatura = resultado?.assinaturaPlayback
      if (!resultado?.semMudancas && precisaRelerPlayback(assinatura, playbackLido.value)) {
        await useProgressoStore().carregar()
        if (typeof assinatura === 'string' && assinatura) playbackLido.value = assinatura
      }
      // devolve o relatório (e não só `true`): é com ele que o cartão diz o que entrou
      return resultado || true
    } catch (e) {
      const esperaPlano = esperaDoPlano(e)
      if (esperaPlano) proximaPermitida.value = Date.now() + esperaPlano
      else if (eIndisponivel(e)) pausadoAte.value = Date.now() + PAUSA_APOS_FALHA_MS
      if (!silencioso) erro.value = e?.message || 'Não foi possível sincronizar com o Trakt.'
      if (eReautorizacao(e)) {
        cache.value = { ...cache.value, conectado: false }
      }
      return false
    } finally {
      sincronizando.value = false
    }
  }

  async function desconectar() {
    carregando.value = true
    erro.value = ''
    try {
      await desconectarTrakt()
      cache.value = { conectado: false, ultimaSincronizacao: null }
      proximaPermitida.value = 0
      playbackLido.value = ''
      useProgressoStore().limpar() // o progresso vinha do Trakt: sem ele, some
      return true
    } catch (e) {
      erro.value = e?.message || 'Não foi possível desconectar do Trakt.'
      return false
    } finally {
      carregando.value = false
    }
  }

  return {
    conectado: computed(() => Boolean(cache.value?.conectado)),
    ultimaSincronizacao: computed(() => cache.value?.ultimaSincronizacao || null),
    carregando,
    sincronizando,
    erro,
    inicializar,
    atualizarStatus,
    conectar,
    sincronizar,
    desconectar,
  }
})
