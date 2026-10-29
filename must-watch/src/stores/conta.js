import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { consumirErroLoginGoogle, entrarComGoogle, haviaSessaoGoogle, obterEstadoContaFirebase, sairDaContaGoogle } from '@/services/firebase/base'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from './acompanhamento'
import { useConfigStore } from '@/stores/config'
import { useTraktStore } from '@/stores/trakt'
import { planoDaConta } from '@/utils/planos'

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

  /*
   * Com sessão, quem manda é o token. Sem sessão nenhuma (visitante que ainda não fez
   * nada, ou um aparelho que perdeu a sessão guardada — o Safari apaga os dados do site
   * depois de dias sem uso), vale o último "tem acesso" salvo: quem já entrou no beta não
   * precisa do código de novo. Sair da conta apaga esse salvo.
   */
  const acesso = computed(() => (usuario.value ? Boolean(usuario.value.acesso) : acessoSalvo.value))

  const conectadoGoogle = computed(() => Boolean(usuario.value?.anonimo === false && usuario.value?.email))
  /*
   * "Parece Google" até a conferência: o Firebase só sobe depois da primeira tela (main.js), e a
   * marca de sessão Google deste aparelho deixa a Início desenhar o "Continuar assistindo" de
   * cara, em vez de ele surgir segundos depois empurrando tudo. Só para o que é do aparelho
   * (o histórico local); o que precisa da conta de verdade continua em `conectadoGoogle`.
   */
  const sessaoGoogleSalva = haviaSessaoGoogle()
  const pareceGoogle = computed(() => conectadoGoogle.value || (!verificada.value && sessaoGoogleSalva))

  async function atualizar(forcarToken = false) {
    if (atualizacaoPendente) return atualizacaoPendente

    atualizacaoPendente = (async () => {
      try {
        usuario.value = await obterEstadoContaFirebase(forcarToken)
        /* Já conferimos com o Firebase, mesmo que a resposta tenha sido "ninguém
           conectado": sem marcar isto, a tela de entrada ficaria em "verificando…" para
           sempre e a guarda do router reconsultaria a cada navegação. */
        verificada.value = true
        if (usuario.value) {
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
      // sair apaga o acesso salvo: sem isto, sem sessão o app ainda valeria o antigo
      acessoSalvo.value = false
      salvarAcesso(false)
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
      // sob demanda: só quem digita um código precisa do módulo dos convites
      // (a ação desta store também se chama resgatarConvite: o do banco entra com outro nome)
      const { resgatarConvite: resgatarNoBanco } = await import('@/repositorios/convites')
      await resgatarNoBanco(codigo)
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
    // plano da assinatura (claim do token; admin vale como Cinéfilo) — ver utils/planos.js.
    // null enquanto a conta não foi conferida: "ainda não sei" não é "Grátis". As regras de
    // aparência (cor, abas, abertura, agenda) mantêm a escolha guardada nesse meio-tempo, e o selo
    // dos planos espera (usePlano → pronto): antes, quem assina via a cor padrão e os selos por um
    // instante, e tudo trocava quando a conta chegava.
    plano: computed(() => (verificada.value ? planoDaConta(usuario.value) : null)),
    conectadoGoogle,
    pareceGoogle,
    atualizar,
    entrarGoogle,
    sairGoogle,
  }
})
