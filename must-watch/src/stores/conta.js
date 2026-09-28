import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  consumirErroLoginGoogle,
  entrarComGoogle,
  obterEstadoContaFirebase,
  sairDaContaGoogle,
} from '@/services/firebase'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useConfigStore } from '@/stores/config'
import { useTraktStore } from '@/stores/trakt'

const MENSAGENS_ERRO = {
  'auth/popup-closed-by-user': 'A janela do Google foi fechada antes do login.',
  'auth/cancelled-popup-request': 'O login do Google foi cancelado.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Tente novamente.',
  'auth/operation-not-allowed': 'O login com Google ainda não está habilitado no Firebase.',
  'auth/unauthorized-domain':
    'Este endereço não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).',
  'auth/network-request-failed': 'Sem conexão com o Google. Verifique a internet e tente de novo.',
  'auth/web-storage-unsupported': 'O navegador está bloqueando o armazenamento do site (modo anônimo?).',
}

function mensagemDeErro(e) {
  if (!e) return ''
  const texto = MENSAGENS_ERRO[e.code] || e.message || 'Não foi possível entrar com o Google.'
  // O código ajuda a descobrir o problema quando a mensagem é genérica
  return e.code && !MENSAGENS_ERRO[e.code] ? `${texto} (${e.code})` : texto
}

export const useContaStore = defineStore('conta', () => {
  const usuario = ref(null)
  const carregando = ref(false)
  const erro = ref('')
  let atualizacaoPendente = null

  async function atualizar(forcarToken = false) {
    if (atualizacaoPendente) return atualizacaoPendente

    atualizacaoPendente = (async () => {
      try {
        usuario.value = await obterEstadoContaFirebase(forcarToken)
        // Erro ao voltar do Google (login por redirect): mostra em Ajustes
        const erroRedirect = consumirErroLoginGoogle()
        if (erroRedirect) erro.value = mensagemDeErro(erroRedirect)
        return usuario.value
      } catch (e) {
        erro.value = e?.message || 'Não foi possível carregar a conta.'
        return null
      } finally {
        atualizacaoPendente = null
      }
    })()

    return atualizacaoPendente
  }

  async function sincronizarDadosDaConta(forcar = false) {
    const historico = useHistoricoStore()
    const listas = useListasStore()
    const config = useConfigStore()

    historico.resetarSessaoFirebase()
    listas.resetarSessaoFirebase()
    config.resetarSessaoFirebase()

    await Promise.all([
      historico.inicializarFirebase(forcar),
      listas.inicializarFirebase(forcar),
      config.inicializarFirebase(forcar),
    ])
  }

  async function aposTrocaDeConta() {
    await sincronizarDadosDaConta(true)

    const trakt = useTraktStore()
    if (usuario.value?.anonimo === false) {
      await trakt.atualizarStatus()
    }
  }

  async function entrarGoogle() {
    erro.value = ''
    carregando.value = true
    try {
      const resultado = await entrarComGoogle()
      if (resultado?.usuario) {
        usuario.value = await atualizar()
        await aposTrocaDeConta()
      }
      return true
    } catch (e) {
      erro.value = mensagemDeErro(e)
      return false
    } finally {
      // No redirect o documento será navegado antes deste ponto.
      carregando.value = false
    }
  }

  async function sairGoogle() {
    erro.value = ''
    carregando.value = true
    try {
      await sairDaContaGoogle()
      usuario.value = await atualizar()
      await aposTrocaDeConta()
      return true
    } catch (e) {
      erro.value = e?.message || 'Não foi possível sair da conta.'
      return false
    } finally {
      carregando.value = false
    }
  }

  return {
    usuario,
    carregando,
    erro,
    anonimo: computed(() => Boolean(usuario.value?.anonimo)),
    conectadoGoogle: computed(() => Boolean(usuario.value?.anonimo === false && usuario.value?.email)),
    atualizar,
    entrarGoogle,
    sairGoogle,
  }
})
