/* Configurações do app: agenda da semana e filtros da Sessão do dia */
import { defineStore } from 'pinia'
import { computed, watch } from 'vue'
import { AVISOS_PADRAO } from '@/utils/avisos'
import { HOME_PADRAO } from '@/utils/secoesInicio'
import { APARENCIA_PADRAO, aplicarDestaque, aplicarTamanhoTexto, destaqueAplicado } from '@/utils/aparencia'
import { NAO_MOSTRAR_PADRAO } from '@/utils/naoMostrar'
import { AGENDA_PADRAO } from '@/utils/agenda'
import { useContaStore } from './conta'
import { useTemaStore } from './tema'
import { aplicarTema, temasLigados } from '@/utils/temas'
import { PERFIL_PADRAO, limparPerfil } from '@/utils/perfil'
import { REGIAO_LOCAL_PADRAO, aplicarRegiao, normalizarRegiao } from '@/utils/regiao'
import { focoEscolhido } from '@/utils/foco'
import { useLocalStorage } from '@vueuse/core'
import { firebaseConfigurado, obterUsuarioFirebase, garantirUsuarioFirebase } from '@/services/firebase/base'
import { carregarConfig, salvarConfig } from '@/repositorios/usuario'

/* Gêneros de FILME do TMDB (séries usam uma lista um pouco diferente — fica para depois) */
export const CATALOGO_GENEROS = [
  { id: 28, nome: 'Ação' },
  { id: 12, nome: 'Aventura' },
  { id: 16, nome: 'Animação' },
  { id: 35, nome: 'Comédia' },
  { id: 80, nome: 'Crime' },
  { id: 99, nome: 'Documentário' },
  { id: 18, nome: 'Drama' },
  { id: 10751, nome: 'Família' },
  { id: 14, nome: 'Fantasia' },
  { id: 36, nome: 'História' },
  { id: 27, nome: 'Terror' },
  { id: 10402, nome: 'Música' },
  { id: 9648, nome: 'Mistério' },
  { id: 10749, nome: 'Romance' },
  { id: 878, nome: 'Ficção científica' },
  { id: 53, nome: 'Suspense' },
  { id: 10752, nome: 'Guerra' },
  { id: 37, nome: 'Faroeste' },
]

/* Um gênero por dia da semana (índice 0 = domingo). Mora em utils/agenda.js, junto das
   regras que a tela de ajuste usa; segue saindo daqui para quem já importava do store. */
export { AGENDA_PADRAO } from '@/utils/agenda'

export const FILTROS_PADRAO = {
  paginasMax: 20,
  anoMin: 1970,
  duracaoMax: 240,
  streamingAtivo: false,
  streamingSelecionados: [],
}

const copiar = (valor) => JSON.parse(JSON.stringify(valor))

export const useConfigStore = defineStore('config', () => {
  // useLocalStorage lê e grava sozinho: mudou o valor, já está salvo
  const agenda = useLocalStorage(
    'mustwatch:agenda',
    AGENDA_PADRAO.map((a) => ({ ...a })),
  )
  const filtros = useLocalStorage(
    'mustwatch:filtros',
    { ...FILTROS_PADRAO, streamingSelecionados: [] },
    { mergeDefaults: true },
  )
  const uidAssociado = useLocalStorage('mustwatch:config-uid', '')
  // Conteúdo adulto permanece oculto por padrão e só é liberado por escolha explícita.
  const mostrarConteudoAdulto = useLocalStorage('mustwatch:conteudo-adulto', false)
  // sobre o que avisar (Ajustes → Avisos); tudo ligado por padrão. Vai com a conta.
  const avisos = useLocalStorage('mustwatch:avisos-tipos', { ...AVISOS_PADRAO }, { mergeDefaults: true })
  // seções da Início: ordem e quais aparecem (utils/secoesInicio.js); vazio = padrão do app
  const home = useLocalStorage('mustwatch:home', copiar(HOME_PADRAO), { mergeDefaults: true })
  // Aparência (utils/aparencia.js): formato do cartão, cor de destaque, tela de abertura e abas
  const aparencia = useLocalStorage('mustwatch:aparencia', copiar(APARENCIA_PADRAO), { mergeDefaults: true })
  // "Não me mostre" (utils/naoMostrar.js): gêneros bloqueados e títulos escondidos
  const naoMostrar = useLocalStorage('mustwatch:nao-mostrar', copiar(NAO_MOSTRAR_PADRAO), { mergeDefaults: true })
  // Perfil preenchido pela pessoa (utils/perfil.js): nome, nascimento, foto, favoritos
  const perfil = useLocalStorage('mustwatch:perfil', copiar(PERFIL_PADRAO), { mergeDefaults: true })
  // Região e idioma (utils/regiao.js): mudam o que o TMDB responde, não como o app parece
  const regiao = useLocalStorage('mustwatch:regiao', copiar(REGIAO_LOCAL_PADRAO), { mergeDefaults: true })
  // O foco (utils/foco.js): organizar, dublagem ou os dois — arruma a Início e a aba dos títulos.
  // '' = ainda não escolheu (age como "os dois")
  const foco = useLocalStorage('mustwatch:foco', '')

  /* vale para a próxima consulta ao TMDB; quem troca limpa o cache e recarrega (ver a tela) */
  watch(regiao, (r) => aplicarRegiao(r), { immediate: true, deep: true })

  /*
   * A cor vale no app inteiro: aplica agora e a cada troca (inclusive ao chegar de outro
   * aparelho). Passa pelo plano — quem não tem direito às cores vê o dourado, mas a escolha
   * continua guardada e volta sozinha ao assinar (utils/planos.js).
   * Com um tema do momento valendo (e ligado em Aparência), a cor e a luz do fundo são as dele
   * (utils/temas.js); a escolha da pessoa volta quando o tema acaba.
   */
  // o tamanho do texto (Aparência): agora e a cada troca, inclusive vindo de outro aparelho
  watch(() => aparencia.value?.tamanhoTexto, (id) => aplicarTamanhoTexto(id), { immediate: true })

  const planoAtual = () => useContaStore().plano
  const tema = useTemaStore()
  const temaAplicado = computed(() => (temasLigados(aparencia.value) ? tema.doMomento : null))
  watch(
    [() => aparencia.value?.destaque, planoAtual, temaAplicado],
    () => {
      aplicarDestaque(temaAplicado.value?.destaque || destaqueAplicado(aparencia.value, planoAtual()))
      aplicarTema(temaAplicado.value)
    },
    { immediate: true },
  )

  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null
  let sincronizandoRemoto = false
  let filaPersistencia = Promise.resolve()
  let timerPersistencia = null
  let ultimoPersistido = ''

  function snapshotLocal() {
    return {
      agenda: copiar(agenda.value),
      filtros: copiar(filtros.value),
      avisos: copiar(avisos.value),
      home: copiar(home.value),
      aparencia: copiar(aparencia.value),
      naoMostrar: copiar(naoMostrar.value),
      perfil: limparPerfil(perfil.value),
      regiao: normalizarRegiao(regiao.value),
      foco: focoEscolhido(foco.value),
    }
  }

  function persistirAtual() {
    if (!firebaseConfigurado || !firebaseInicializado || sincronizandoRemoto) return

    if (timerPersistencia) clearTimeout(timerPersistencia)
    timerPersistencia = setTimeout(() => {
      timerPersistencia = null
      const snapshot = snapshotLocal()
      const assinatura = JSON.stringify(snapshot)
      if (assinatura === ultimoPersistido) return
      ultimoPersistido = assinatura
      filaPersistencia = filaPersistencia
        .catch(() => {})
        .then(async () => {
          // mudar um ajuste é a ação que faz nascer a conta de visitante
          firebaseUid = firebaseUid || (await garantirUsuarioFirebase())?.uid || null
          if (!firebaseUid) return
          uidAssociado.value = firebaseUid
          await salvarConfig(firebaseUid, snapshot)
        })
        .catch((erro) => {
          // Permite tentar novamente depois de uma falha.
          ultimoPersistido = ''
          console.error('[Must Watch] Falha ao sincronizar configurações no Firestore:', erro)
        })
    }, 500)
  }

  watch([agenda, filtros, avisos, home, aparencia, naoMostrar, perfil, regiao, foco], persistirAtual, { deep: true })

  async function inicializarFirebase(forcar = false) {
    if (forcar) {
      firebaseUid = null
      firebaseInicializado = false
      inicializando = null
    }
    if (firebaseInicializado) return
    if (inicializando) return inicializando

    inicializando = (async () => {
      if (!firebaseConfigurado) {
        firebaseInicializado = true
        return
      }

      try {
        const usuario = await obterUsuarioFirebase()
        const uid = usuario?.uid || null
        if (!uid) {
        /* Saiu da conta: sem sessão, mas havia uma antes. Limpa o aparelho para não
           deixar os dados de quem saiu à mostra (era o que acontecia antes, quando sair
           criava uma conta de visitante nova e isso contava como "mudou de conta"). */
          if (uidAssociado.value) {
            sincronizandoRemoto = true
            agenda.value = AGENDA_PADRAO.map((a) => ({ ...a }))
            filtros.value = { ...FILTROS_PADRAO, streamingSelecionados: [] }
            avisos.value = { ...AVISOS_PADRAO }
            home.value = copiar(HOME_PADRAO)
            aparencia.value = copiar(APARENCIA_PADRAO)
            naoMostrar.value = copiar(NAO_MOSTRAR_PADRAO)
            perfil.value = copiar(PERFIL_PADRAO)
            regiao.value = copiar(REGIAO_LOCAL_PADRAO)
            foco.value = ''
            sincronizandoRemoto = false
            uidAssociado.value = ''
          }
          return
        }
        firebaseUid = uid

        const remoto = await carregarConfig(uid)
        const mudouDeConta = Boolean(uidAssociado.value && uidAssociado.value !== uid)

        if (remoto) {
          sincronizandoRemoto = true
          agenda.value = Array.isArray(remoto.agenda) && remoto.agenda.length
            ? remoto.agenda
            : AGENDA_PADRAO.map((a) => ({ ...a }))
          filtros.value = {
            ...FILTROS_PADRAO,
            ...(remoto.filtros && typeof remoto.filtros === 'object' ? remoto.filtros : {}),
            streamingSelecionados: Array.isArray(remoto.filtros?.streamingSelecionados)
              ? remoto.filtros.streamingSelecionados
              : [],
          }
          avisos.value = { ...AVISOS_PADRAO, ...(remoto.avisos && typeof remoto.avisos === 'object' ? remoto.avisos : {}) }
          home.value = {
            ordem: Array.isArray(remoto.home?.ordem) ? remoto.home.ordem : [],
            ocultas: Array.isArray(remoto.home?.ocultas) ? remoto.home.ocultas : [],
            // as listas promovidas a seção também vêm da conta (antes ficavam para trás)
            listas: Array.isArray(remoto.home?.listas) ? remoto.home.listas : [],
          }
          aparencia.value = {
            ...APARENCIA_PADRAO,
            ...(remoto.aparencia && typeof remoto.aparencia === 'object' ? remoto.aparencia : {}),
            abas: Array.isArray(remoto.aparencia?.abas) ? remoto.aparencia.abas : APARENCIA_PADRAO.abas,
          }
          naoMostrar.value = {
            generos: Array.isArray(remoto.naoMostrar?.generos) ? remoto.naoMostrar.generos : [],
            titulos: Array.isArray(remoto.naoMostrar?.titulos) ? remoto.naoMostrar.titulos : [],
          }
          perfil.value = limparPerfil(remoto.perfil || {})
          regiao.value = normalizarRegiao(remoto.regiao || {})
          // conta antiga, sem foco salvo: fica o que a pessoa acabou de escolher neste aparelho
          foco.value = remoto.foco ? focoEscolhido(remoto.foco) : mudouDeConta ? '' : focoEscolhido(foco.value)
          sincronizandoRemoto = false
        } else if (mudouDeConta) {
          sincronizandoRemoto = true
          agenda.value = AGENDA_PADRAO.map((a) => ({ ...a }))
          filtros.value = { ...FILTROS_PADRAO, streamingSelecionados: [] }
          avisos.value = { ...AVISOS_PADRAO }
          home.value = copiar(HOME_PADRAO)
          aparencia.value = copiar(APARENCIA_PADRAO)
          naoMostrar.value = copiar(NAO_MOSTRAR_PADRAO)
          perfil.value = copiar(PERFIL_PADRAO)
          regiao.value = copiar(REGIAO_LOCAL_PADRAO)
          foco.value = ''
          sincronizandoRemoto = false
        } else {
          // Primeira sincronização: mantém os ajustes que já estavam no
          // localStorage e grava essa configuração na conta atual.
          await salvarConfig(uid, snapshotLocal())
        }

        uidAssociado.value = uid
        ultimoPersistido = JSON.stringify(snapshotLocal())
      } catch (erro) {
        sincronizandoRemoto = false
        console.error('[Must Watch] Falha ao sincronizar configurações com o Firebase:', erro)
      } finally {
        firebaseInicializado = true
      }
    })()

    await inicializando
  }

  function definirGeneroDoDia(indiceDia, generoId) {
    const genero = CATALOGO_GENEROS.find((g) => g.id === generoId)
    if (!genero) return
    agenda.value[indiceDia] = { ...agenda.value[indiceDia], genero: genero.id, nome: genero.nome }
  }

  function restaurarAgenda() {
    agenda.value = AGENDA_PADRAO.map((a) => ({ ...a }))
  }

  return {
    agenda,
    filtros,
    mostrarConteudoAdulto,
    avisos,
    home,
    aparencia,
    temaAplicado,
    naoMostrar,
    perfil,
    regiao,
    foco,
    definirGeneroDoDia,
    restaurarAgenda,
    inicializarFirebase,
    resetarSessaoFirebase: () => {
      firebaseUid = null
      firebaseInicializado = false
      inicializando = null
    },
  }
})
