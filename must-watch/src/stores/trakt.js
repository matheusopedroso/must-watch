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

// Intervalo mínimo entre sincronizações automáticas (o botão "Sincronizar" ignora isso)
const CACHE_MINIMO_MS = 5 * 60 * 1000

export const useTraktStore = defineStore('trakt', () => {
  const cache = useLocalStorage('mustwatch:trakt', {
    conectado: false,
    ultimaSincronizacao: null,
  })
  const carregando = ref(false)
  const sincronizando = ref(false)
  const erro = ref('')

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

    sincronizando.value = true
    if (!silencioso) erro.value = ''

    try {
      const resultado = await sincronizarTrakt()
      if (resultado?.conectado === false) {
        cache.value = { ...cache.value, conectado: false }
        return false
      }

      cache.value = {
        ...cache.value,
        conectado: true,
        ultimaSincronizacao: resultado?.ultimaSincronizacao || Date.now(),
      }

      const historico = useHistoricoStore()
      await historico.recarregarFirebase()
      return true
    } catch (e) {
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
