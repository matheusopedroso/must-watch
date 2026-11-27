/*
 * O motor da importação de dublagens em lote (admin). Não fala com nada sozinho: recebe as
 * funções da wiki, do banco e da auditoria (`deps`), e por isso roda nos testes com uma wiki de
 * mentira (tests/importacao-lote-motor.test.mjs). Quem liga as de verdade é
 * composables/useImportacaoLote.js; as regras puras ficam em utils/importacaoLote.js.
 *
 * Percorre uma categoria da Dublagem Wiki em blocos de 50, pula o que já foi feito (memória
 * deste navegador + consulta ao banco, sem abrir a página) e importa uma página por vez. O
 * progresso fica no navegador e no Firestore: dá para pausar, fechar a aba e continuar.
 *
 * Franquia diária (utils/franquiaDiaria.js): perto do limite de gravações grátis do dia, espera a
 * franquia renovar (4h em Brasília) e continua sozinho; "Começar de madrugada" já começa esperando.
 * A espera é em passos de 30 s: pausar funciona na hora. Com a aba aberta e o computador acordado.
 */
import { computed, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { marcarAutomacao } from '@/services/portaoDeGravacao'
import { FOLGA_DEPOIS_DA_RENOVACAO, LIMITE_DA_IMPORTACAO, motivoDaPausa, proximaRenovacao } from '@/utils/franquiaDiaria'
import {
  LIMITE_VISTAS, MAX_ERROS_SEGUIDOS, MAX_REGISTRO, MOTIVO_AUDITORIA, PAUSA_ENTRE_PAGINAS, SALVAR_A_CADA,
  avisoErrosNaFila, categoriaPorNome, entradaDoRegistro, estadoInicial, estadoRetomado, jaComecou as comecou,
  linksDasPaginas, paginasNoBanco, podePular, progressoParaSalvar, semAsVistas, somarResultado, vistasLimitadas,
} from '@/utils/importacaoLote'
import { hora } from '@/utils/datas'

/*
 * deps: {
 *   listarPaginas(categoria, continuar, { aPartirDe }) → { titulos, pageids, continuar }
 *   importarPagina(pagina, tipo) → { status, titulo, chave, tipo, id, atores, mensagem }
 *     status 'dublanet-fora': o DubLanet não respondeu e nada foi gravado → o lote pausa nessa página
 *   urlDaPagina(titulo), paginasJaImportadas({ pageids, urls }) → { pageids: Set, urls: Set }
 *   carregarProgresso(categoria), salvarProgresso(categoria, progresso)
 *   listarErros({ depoisDe, limite }) → { itens, fim }   (a Auditoria)
 *   registrarProblema(problema), resolverProblema({ chave, pagina }), idAuditoria(pagina)
 *   confirmar({ titulo, mensagem, confirmar }) → boolean
 *   dormir(ms)
 *   gravacoesHoje() → número (opcional; sem ele, não há limite), agora() → ms (opcional)
 *   leiturasHoje() → número (opcional): perto de LIMITE_LEITURAS_DA_AUTOMACAO também pausa
 *   exclusoesHoje() → número (opcional), atualizarUso() → Promise (opcional: relê o uso real do projeto,
 *   services/usoReal.js, antes de cada conferência — ele mesmo só consulta de 5 em 5 min)
 *   limiteGravacoes (opcional, padrão LIMITE_DA_IMPORTACAO)
 * }
 */
const PASSO_DA_ESPERA = 30_000
export function criarImportacaoLote(deps) {
  const estado = useLocalStorage('mustwatch:importacao-lote', estadoInicial(), { mergeDefaults: true })
  // páginas já vistas neste navegador (as mais recentes): título -> { status, em }
  const vistas = useLocalStorage('mustwatch:importacao-lote-paginas', {}, { onError: () => { vistas.value = {} } })
  // últimas páginas processadas — guardadas no navegador para aparecerem ao voltar
  const registro = useLocalStorage('mustwatch:importacao-lote-registro', [], { onError: () => { registro.value = registro.value.slice(0, 10) } })

  const agora = deps.agora || Date.now
  const limite = deps.limiteGravacoes ?? LIMITE_DA_IMPORTACAO
  const gravacoesHoje = () => (deps.gravacoesHoje ? deps.gravacoesHoje() : 0)

  const rodando = ref(false)
  const esperando = ref(0) // ms em que volta a importar (0 = não está esperando a franquia)
  const gravacoes = ref(gravacoesHoje()) // da franquia de hoje, para a tela
  const atual = ref('')
  const retomadoDoBanco = ref(false)
  const buscandoErros = ref(false)
  let parar = false

  const categoriaAtual = computed(() => categoriaPorNome(estado.value.categoria))
  const jaComecou = computed(() => comecou(estado.value))
  const totalVistas = computed(() => Object.keys(vistas.value).length)

  const lembrarVistas = (novas) => { vistas.value = vistasLimitadas(vistas.value, novas, LIMITE_VISTAS) }

  /* tira do bloco o que já foi feito: pela memória daqui e pelo Firestore */
  async function filtrarJaFeitas(titulos, pageids = {}) {
    const pendentes = titulos.filter((t) => !podePular(vistas.value[t]))
    if (!pendentes.length) return { restantes: [], puladas: titulos.length }
    const links = linksDasPaginas(pendentes, deps.urlDaPagina)
    let noBanco = { pageids: new Set(), urls: new Set() }
    try {
      noBanco = await deps.paginasJaImportadas({
        pageids: pendentes.map((t) => pageids[t]).filter(Boolean),
        urls: [...links.keys()],
      })
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível conferir as páginas já importadas:', erro)
    }
    const feitas = paginasNoBanco(pendentes, pageids, noBanco, links)
    if (feitas.size) lembrarVistas(Object.fromEntries([...feitas].map((t) => [t, { status: 'ja-tem', em: Date.now() }])))
    const restantes = pendentes.filter((t) => !feitas.has(t))
    return { restantes, puladas: titulos.length - restantes.length }
  }

  function anotar(pagina, resultado) {
    // auditoria: guarda o problema (todas as páginas, em qualquer navegador) ou limpa se deu certo
    const motivo = MOTIVO_AUDITORIA[resultado.status]
    if (motivo) {
      deps.registrarProblema({
        id: deps.idAuditoria(pagina),
        motivo,
        origem: 'lote',
        titulo: resultado.titulo || null,
        chave: resultado.chave || null,
        pagina,
        url: deps.urlDaPagina(pagina),
        mensagem: resultado.mensagem || null,
      })
    } else {
      deps.resolverProblema({ chave: resultado.chave, pagina })
    }
    registro.value = [entradaDoRegistro(pagina, resultado), ...registro.value].slice(0, MAX_REGISTRO)
    lembrarVistas({ [pagina]: { status: resultado.status, em: Date.now() } })
    estado.value.ultima = pagina
    estado.value.totais = somarResultado(estado.value.totais, resultado)
  }

  /* Progresso no Firestore: a cada bloco, a cada 10 páginas e ao pausar */
  function salvarProgresso() {
    deps.salvarProgresso(estado.value.categoria, progressoParaSalvar(estado.value)).catch(() => {})
  }

  /* o próximo bloco de páginas da categoria → false se não há mais nada */
  // "concluída" salvo antes da correção do cursor vencido (nov/2026): confere 1 vez por sessão se a
  // wiki tem páginas depois da última feita (1 consulta à wiki, nada no banco) antes de acreditar
  let fimConferido = false
  async function proximoBloco() {
    if (estado.value.terminou && !fimConferido && estado.value.ultima && !categoriaAtual.value.novidades && !estado.value.fila.length) {
      fimConferido = true
      const depois = await deps.listarPaginas(estado.value.categoria, null, { aPartirDe: estado.value.ultima })
      if (depois.titulos.some((t) => t !== estado.value.ultima)) {
        estado.value = { ...estado.value, terminou: false, continuar: null, aPartirDe: estado.value.ultima }
      }
    }
    if (estado.value.terminou) return false
    atual.value = 'Buscando mais páginas na wiki…'
    const vinhaDeUmCursor = Boolean(estado.value.continuar)
    let bloco = await deps.listarPaginas(estado.value.categoria, estado.value.continuar, { aPartirDe: estado.value.aPartirDe })
    // lista vazia vindo de um cursor (que pode ter vencido): antes de dar a categoria por concluída,
    // tenta de novo a partir da última página feita (a ordem é alfabética)
    if (vinhaDeUmCursor && !bloco.titulos.length && !bloco.continuar && estado.value.ultima) {
      bloco = await deps.listarPaginas(estado.value.categoria, null, { aPartirDe: estado.value.ultima })
    }
    estado.value.continuar = bloco.continuar
    estado.value.aPartirDe = ''
    salvarProgresso()
    if (!bloco.continuar) { estado.value.terminou = true; fimConferido = true } // o fim visto agora já é o de verdade
    if (!bloco.titulos.length) return false
    // pula o que já foi feito, sem abrir cada página
    atual.value = 'Conferindo o que já foi importado…'
    const { restantes, puladas } = await filtrarJaFeitas(bloco.titulos, bloco.pageids)
    estado.value.totais.puladas = (estado.value.totais.puladas || 0) + puladas
    estado.value.fila = restantes
    return true
  }

  /* espera até `ate` (ms) em passos curtos; → false se pausaram no meio */
  async function esperarAte(ate, texto) {
    esperando.value = ate
    salvarProgresso()
    while (!parar && agora() < ate) {
      atual.value = texto
      await deps.dormir(Math.min(PASSO_DA_ESPERA, ate - agora()))
    }
    esperando.value = 0
    gravacoes.value = gravacoesHoje()
    return !parar
  }
  const quandoRenova = () => proximaRenovacao(agora()) + FOLGA_DEPOIS_DA_RENOVACAO

  /* madrugada: true começa só depois que a franquia do dia renovar */
  async function iniciar({ madrugada = false } = {}) {
    if (rodando.value) return
    rodando.value = true
    parar = false
    let errosSeguidos = 0
    try {
      if (madrugada) {
        const ate = quandoRenova()
        if (!(await esperarAte(ate, `Agendado: começa às ${hora(ate)}, quando a franquia de gravações renova. Deixe a aba aberta e o computador acordado.`))) return
      }
      // "Novidades da wiki" já lida até o fim: começa uma leitura nova (só o que mudou desde então)
      if (categoriaAtual.value.repetir && estado.value.terminou && !estado.value.fila.length) {
        estado.value = { ...estado.value, continuar: null, terminou: false }
      }
      while (!parar) {
        // perto do limite grátis de hoje (o uso real do projeto): espera renovar e continua sozinho
        // (e as gravações do lote passam pelo portão do admin sem pergunta: services/portaoDeGravacao.js)
        marcarAutomacao()
        if (deps.atualizarUso) await deps.atualizarUso().catch(() => {})
        gravacoes.value = gravacoesHoje()
        const motivo = motivoDaPausa({
          gravacoes: gravacoes.value,
          leituras: deps.leiturasHoje ? deps.leiturasHoje() : 0,
          exclusoes: deps.exclusoesHoje ? deps.exclusoesHoje() : 0,
        }, { limiteGravacoes: limite })
        if (motivo) {
          const ate = quandoRenova()
          if (!(await esperarAte(ate, `Pausado até ${hora(ate)}: ${motivo}, perto do limite grátis. Continua sozinho com a aba aberta.`))) break
          continue
        }
        if (!estado.value.fila.length) {
          if (!(await proximoBloco())) break
          if (!estado.value.fila.length) continue
        }

        const pagina = estado.value.fila[0]
        atual.value = pagina
        try {
          const resultado = await deps.importarPagina(pagina, categoriaAtual.value.tipo)
          // o DubLanet não respondeu (manutenção, lento): nada desta página foi gravado; ela continua
          // na fila (não vira "vista") e o lote para — continuar depois a importa inteira
          if (resultado?.status === 'dublanet-fora') {
            atual.value = `Pausado: ${resultado.mensagem || 'o DubLanet não respondeu'}. Nada de “${pagina}” foi gravado; continue quando o site voltar.`
            break
          }
          anotar(pagina, resultado)
          errosSeguidos = 0
        } catch (erro) {
          anotar(pagina, { status: 'erro', mensagem: erro?.message || String(erro) })
          errosSeguidos++
          if (errosSeguidos >= MAX_ERROS_SEGUIDOS) {
            atual.value = `Pausado: ${MAX_ERROS_SEGUIDOS} erros seguidos. Confira a conexão e continue.`
            break
          }
        }
        estado.value.fila = estado.value.fila.slice(1)
        gravacoes.value = gravacoesHoje()
        if (estado.value.totais.processadas % SALVAR_A_CADA === 0) salvarProgresso()
        await deps.dormir(PAUSA_ENTRE_PAGINAS)
      }
    } catch (erro) {
      atual.value = `Pausado: não foi possível listar as páginas (${erro?.message || erro}).`
    } finally {
      rodando.value = false
      esperando.value = 0
      salvarProgresso()
      if (estado.value.terminou && !estado.value.fila.length) {
        atual.value = categoriaAtual.value.novidades ? 'Novidades em dia ✓ Na próxima vez, lê só o que mudar a partir de agora.' : 'Categoria concluída ✓'
      }
      else if (parar) atual.value = 'Pausado.'
    }
  }

  function pausar() {
    parar = true
    atual.value = esperando.value ? 'Pausado.' : 'Pausando depois desta página…'
  }
  /* saiu da tela: termina a página atual e para (sem mexer no aviso) */
  function interromper() { parar = true }

  /* se o navegador perdeu o estado (localStorage apagado), retoma do Firestore ao abrir */
  async function retomarDoBanco() {
    if (jaComecou.value || estado.value.continuar) return
    const salvo = await deps.carregarProgresso(estado.value.categoria).catch(() => null)
    const retomado = estadoRetomado(estado.value, salvo)
    if (!retomado) return
    estado.value = retomado
    retomadoDoBanco.value = true
  }

  function trocarCategoria(nome) {
    if (rodando.value) return
    estado.value = estadoInicial(nome)
    registro.value = []
    atual.value = ''
    retomadoDoBanco.value = false
    fimConferido = false
    retomarDoBanco()
  }

  async function recomecar() {
    if (rodando.value) return
    if (!(await deps.confirmar({ titulo: 'Recomeçar a categoria?', mensagem: 'Os totais serão zerados. As páginas já feitas são puladas rapidamente.', confirmar: 'Recomeçar' }))) return
    estado.value = estadoInicial(estado.value.categoria)
    registro.value = []
    atual.value = ''
    salvarProgresso() // zera também no banco
  }

  /* esquece as páginas vistas neste navegador (as que estão no banco continuam sendo puladas) */
  async function esquecerVistas() {
    if (rodando.value) return
    if (!(await deps.confirmar({ titulo: 'Esquecer as páginas vistas?', mensagem: 'As que não tiveram correspondência serão tentadas de novo.', confirmar: 'Esquecer' }))) return
    vistas.value = {}
  }

  /*
   * Refazer os erros: as páginas com erro ficam na Auditoria (todas, em qualquer navegador).
   * Entram no começo da fila (até 500 por vez) e a importação segue normalmente depois.
   */
  async function refazerErros() {
    if (rodando.value || buscandoErros.value) return
    buscandoErros.value = true
    try {
      const paginas = []
      let depoisDe = null
      for (let i = 0; i < 5; i++) {
        const { itens, fim } = await deps.listarErros({ depoisDe, limite: 100 })
        paginas.push(...itens.filter((p) => p.motivo === 'erro' && p.pagina).map((p) => p.pagina))
        if (fim || !itens.length) break
        depoisDe = itens[itens.length - 1].ultimaEm
      }
      const novas = [...new Set(paginas)].filter((p) => !estado.value.fila.includes(p))
      if (!novas.length) {
        atual.value = 'Nenhuma página com erro para refazer ✓'
        return
      }
      vistas.value = semAsVistas(vistas.value, novas) // senão seriam puladas
      estado.value = { ...estado.value, fila: [...novas, ...estado.value.fila] }
      atual.value = avisoErrosNaFila(novas.length)
      iniciar()
    } catch (e) {
      atual.value = `Não foi possível buscar os erros (${e?.message || e}).`
    } finally {
      buscandoErros.value = false
    }
  }

  /* começar a partir de um título (ex.: depois de limpar tudo, retomar de onde parou) */
  function comecarAPartirDe(titulo) {
    const limpo = String(titulo || '').trim()
    if (!limpo || rodando.value) return false
    estado.value = { ...estado.value, continuar: null, aPartirDe: limpo, fila: [], terminou: false }
    atual.value = `Vai começar em “${limpo}”. Toque em Continuar.`
    return true
  }

  return {
    estado, registro, rodando, esperando, gravacoes, limite, atual, retomadoDoBanco, buscandoErros, categoriaAtual, jaComecou, totalVistas,
    iniciar, pausar, interromper, retomarDoBanco, trocarCategoria, recomecar, esquecerVistas, refazerErros, comecarAPartirDe,
  }
}
