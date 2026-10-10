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

// Intervalo mínimo entre sincronizações automáticas (o botão "Sincronizar" ignora isso)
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

  /* Trakt fora do ar, bloqueando ou limitando: não é problema da conta */
  function eIndisponivel(e) {
    const code = String(e?.code || '').toUpperCase()
    return ['UNAVAILABLE', 'RESOURCE_EXHAUSTED', '503', '429', '502', '504'].includes(code)
  }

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
    const ultima = Number(cache.value?.ultimaSincronizacao || 0)
    if (!forcar && ultima && Date.now() - ultima < CACHE_MINIMO_MS) return true
    // Trakt recusou há pouco: não insiste sozinho (evita erro a cada abertura
    // e mais bloqueios). O botão "Sincronizar agora" continua tentando.
    if (!forcar && Date.now() < Number(pausadoAte.value || 0)) return false

    sincronizando.value = true
    if (!silencioso) erro.value = ''

    try {
      const resultado = await sincronizarTrakt({ forcar })
      if (resultado?.conectado === false) {
        cache.value = { ...cache.value, conectado: false }
        return false
      }

      cache.value = {
        ...cache.value,
        conectado: true,
        ultimaSincronizacao: resultado?.ultimaSincronizacao || Date.now(),
      }

      pausadoAte.value = 0
      // nada novo no Trakt (ou nada que mudou o banco): não relê o histórico
      if (!resultado?.semMudancas && resultado?.alteracoes !== 0) {
        const historico = useHistoricoStore()
        await historico.recarregarFirebase()
      }
      // o que ficou pela metade muda a cada sessão, mesmo sem nada novo terminado
      if (!resultado?.semMudancas) await useProgressoStore().carregar()
      // devolve o relatório (e não só `true`): é com ele que o cartão diz o que entrou
      return resultado || true
    } catch (e) {
      if (eIndisponivel(e)) pausadoAte.value = Date.now() + PAUSA_APOS_FALHA_MS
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
