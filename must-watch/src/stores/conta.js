import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  consumirErroLoginGoogle,
  entrarComGoogle,
  obterEstadoContaFirebase,
  resgatarConviteFirebase,
  sairDaContaGoogle,
} from '@/services/firebase'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from './acompanhamento'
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

/*
 * Beta fechado: o último "tem acesso" conhecido fica no navegador. Assim quem já
 * entrou abre o app na hora, sem esperar o Firebase; a confirmação chega logo
 * depois e, se o acesso tiver sido retirado, o App manda para /entrar.
 */
const CHAVE_ACESSO = 'mustwatch:acesso'
const lerAcessoSalvo = () => {
  try { return localStorage.getItem(CHAVE_ACESSO) === '1' } catch { return false }
}
const salvarAcesso = (valor) => {
  try { valor ? localStorage.setItem(CHAVE_ACESSO, '1') : localStorage.removeItem(CHAVE_ACESSO) } catch { /* sem armazenamento */ }
}

export const useContaStore = defineStore('conta', () => {
  const usuario = ref(null)
  const carregando = ref(false)
  const erro = ref('')
  const verificada = ref(false) // já confirmou a conta com o Firebase nesta sessão
  const acessoSalvo = ref(lerAcessoSalvo())
  let atualizacaoPendente = null

  // enquanto não confirma, vale o que ficou salvo; depois, só o token
  const acesso = computed(() => (verificada.value ? Boolean(usuario.value?.acesso) : acessoSalvo.value))

  async function atualizar(forcarToken = false) {
    if (atualizacaoPendente) return atualizacaoPendente

    atualizacaoPendente = (async () => {
      try {
        usuario.value = await obterEstadoContaFirebase(forcarToken)
        if (usuario.value) {
          verificada.value = true
          acessoSalvo.value = Boolean(usuario.value.acesso)
          salvarAcesso(acessoSalvo.value)
        }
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
    const acompanhamento = useAcompanhamentoStore()

    historico.resetarSessaoFirebase()
    listas.resetarSessaoFirebase()
    config.resetarSessaoFirebase()
    acompanhamento.resetarSessaoFirebase()

    await Promise.all([
      historico.inicializarFirebase(forcar),
      listas.inicializarFirebase(forcar),
      config.inicializarFirebase(forcar),
      acompanhamento.inicializarFirebase(forcar),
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

  /* Resgata um código de convite; o token é renovado para trazer a claim `testador` */
  async function resgatarConvite(codigo) {
    erro.value = ''
    carregando.value = true
    try {
      await resgatarConviteFirebase(codigo)
      await atualizar(true)
      if (!usuario.value?.acesso) throw new Error('O código foi aceito, mas o acesso ainda não chegou. Tente entrar de novo.')
      return true
    } catch (e) {
      erro.value = e?.message || 'Não foi possível validar o código.'
      return false
    } finally {
      carregando.value = false
    }
  }

  return {
    usuario,
    carregando,
    erro,
    acesso,
    verificada,
    resgatarConvite,
    anonimo: computed(() => Boolean(usuario.value?.anonimo)),
    conectadoGoogle: computed(() => Boolean(usuario.value?.anonimo === false && usuario.value?.email)),
    atualizar,
    entrarGoogle,
    sairGoogle,
  }
})
