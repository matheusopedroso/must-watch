import { resumoDeTodasAsFontes } from '@/utils/importarTodasAsFontes'
import { computed, ref, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { dataNumerica } from '@/utils/datas'
import { conferirAntesDeGravar } from '@/services/portaoDeGravacao'
import { DUBLANET_NOME } from '@/utils/fichaDublanet'

// obras já tentadas nesta aba do navegador (evita repetir ao voltar para o mesmo título)
const tentadosNaSessao = new Set()

/*
 * Dublagem da obra aberta na página do título:
 *  - carrega a dublagem assim que o título abre (1 leitura, cache de 30 min);
 *  - para o admin, se a obra não tem dublador e não houve tentativa recente,
 *    busca a página na Dublagem Wiki e importa em segundo plano (só o que é seguro);
 *  - antes dessa busca, confere o uso de hoje no projeto (services/portaoDeGravacao.js, sem leitura do
 *    banco): perto do limite grátis, pergunta se quer buscar mesmo assim (antes de ir à wiki, e não no meio).
 *    "Agora não" deixa a obra para depois — o botão de importar continua lá, e a pergunta não volta nesta aba.
 * midia e ehAdmin são refs/computeds da página. A importação (wiki, parser, auditoria) só é
 * baixada quando roda — e só roda para o admin: a página do título não carrega nada disso.
 * Devolve { importandoAuto, situacaoAuto, importarAutomaticamente }.
 */
/*
 * Por que a automática não importou — o DubLanet com o motivo dele (o admin sabe se vale abrir o
 * Importar dublagem): doDublanet é o retorno de encontrarTopicoAutomatico (ou null: nem tentou).
 */
function avisoSemImportar(achado, doDublanet) {
  if (!doDublanet) return achado ? 'Dublagem da wiki já estava cadastrada' : 'Nenhuma dublagem certa na wiki para este título'
  if (doDublanet.motivo === 'varias-versoes') return 'O DubLanet tem mais de uma dublagem para este título: escolha no Importar dublagem'
  if (doDublanet.motivo === 'varios-topicos') return 'Mais de um tópico do DubLanet bate com este título: escolha no Importar dublagem'
  if (doDublanet.motivo === 'nenhum-bateu') return 'Os tópicos do DubLanet com este nome não bateram com o elenco: confira no Importar dublagem'
  if (doDublanet.motivo === 'erro') return `Nada certo na wiki, e não deu para ler o DubLanet agora (${doDublanet.mensagem})`
  if (doDublanet.topico) return 'O tópico do DubLanet não bateu com o elenco do TMDB: confira no Importar dublagem'
  return 'Nenhuma dublagem na wiki nem no DubLanet para este título'
}

export function useImportacaoAutomatica(midia, ehAdmin) {
  const dublagens = useDublagensStore()
  const estudiosStore = useEstudiosStore()
  const ui = useUiStore()

  const importandoAuto = ref(null) // chave da obra enquanto a busca automática roda

  /* Situação da importação automática desta obra (só o admin vê) */
  const situacaoAuto = computed(() => {
    const c = midia.value?.chave
    if (!c) return null
    if (importandoAuto.value === c) return { tipo: 'buscando', texto: 'Procurando a dublagem na Dublagem Wiki e no DubLanet…' }
    const t = dublagens.tentativaDe(c)
    if (!t?.status) return dublagens.temDublagem(c) ? null : { tipo: 'pendente', texto: 'Importação automática ainda não rodou para este título.' }
    const data = dataNumerica(t.em)
    if (t.status === 'importado') return { tipo: 'ok', texto: `Importado automaticamente ${dublagens.fonteDe?.(c)?.nome === DUBLANET_NOME ? 'do DubLanet' : 'da Dublagem Wiki'} em ${data}.` }
    if (t.status === 'sem-pagina') return { tipo: 'aviso', texto: `Nem a wiki nem o DubLanet tinham uma dublagem certa para este título (${data}). Nova tentativa em 30 dias — ou use Importar dublagem.` }
    if (t.status === 'erro') return { tipo: 'erro', texto: `A última tentativa falhou (${data}). Tenta de novo amanhã — ou use Importar dublagem.` }
    return null
  })

  watch(
    [() => (midia.value?.completo ? midia.value.chave : null), ehAdmin],
    async ([c, admin]) => {
      if (!c) return
      await dublagens.carregar(c)
      if (!admin || tentadosNaSessao.has(c) || !dublagens.precisaAutoImportar(c)) return
      tentadosNaSessao.add(c)
      if (!(await temCotaOuConfirma())) return
      if (midia.value?.chave !== c) return // saiu do título enquanto conferia
      importarAutomaticamente(midia.value)
    },
    { immediate: true },
  )

  /* perto do limite grátis do dia: pergunta antes de ir à wiki ("Continuar" libera as gravações da importação) */
  const temCotaOuConfirma = () => conferirAntesDeGravar({
    titulo: 'Buscar a dublagem mesmo assim?',
    acao: 'Buscar a dublagem deste título grava a obra, os dubladores e o resumo dos estúdios',
  })

  async function importarAutomaticamente(obra) {
    const c = obra?.chave
    if (!c) return
    importandoAuto.value = c
    ui.avisar('Procurando a dublagem na Dublagem Wiki…')
    let auditoria = null
    try {
      const [{ encontrarPaginaAutomatica, encontrarTopicoAutomatico, entradasDaImportacao, estudiosUsados, linhasSeguras }, modAuditoria] = await Promise.all([
        import('@/services/importarDublagem'),
        import('@/services/auditoriaDublagens'),
      ])
      auditoria = modAuditoria
      const { idAuditoriaObra, registrarProblemaDublagem, resolverProblemaDublagem } = auditoria
      const existentesDe = (atorId) => dublagens.dubladoresDe(c, atorId)
      let achado = await encontrarPaginaAutomatica(obra, existentesDe)
      // só grava o que é seguro (services/importarDublagem.js → linhasSeguras)
      let seguras = achado ? linhasSeguras(achado.resultado, achado.anoBate) : []
      // 2ª tentativa: a obra sem nenhuma dublagem e nada seguro na wiki → o DubLanet, só com um
      // tópico sem dúvida (utils/indiceDublanet.js); falhar aqui não derruba a tentativa da wiki
      let doDublanet = null
      if (!seguras.length && !dublagens.temDublagem(c)) {
        if (midia.value?.chave === c) ui.avisar('Nada certo na wiki. Procurando no DubLanet…')
        doDublanet = await encontrarTopicoAutomatico(obra, existentesDe).catch((erro) => {
          console.warn('[Must Watch] DubLanet na importação automática:', erro?.message || erro)
          return { motivo: 'erro', mensagem: erro?.message || String(erro), foraDoAr: erro?.code === 'dublanet-fora' }
        })
        console.info('[Must Watch] DubLanet na importação automática:', doDublanet?.motivo || `${doDublanet?.seguras?.length || 0} linhas seguras`, doDublanet?.topicos || doDublanet?.topico || '')
        if (doDublanet?.seguras?.length) {
          achado = { pagina: doDublanet.fonte, resultado: doDublanet.resultado }
          seguras = doDublanet.seguras
        }
      }
      // o DubLanet não respondeu (manutenção, lento): não marca a tentativa nem a Auditoria (a marca "sem
      // página" faria a obra não ser mais buscada) e guarda a obra na fila do "Completar com o DubLanet"
      // (Importar dublagens) — ela também é tentada de novo na próxima vez que abrir o título
      if (!seguras.length && doDublanet?.foraDoAr) {
        await dublagens.marcarFaltaDublanet(c, true).catch(() => false)
        if (midia.value?.chave === c) ui.avisar('Nada certo na wiki, e o DubLanet está fora do ar: o título ficou na fila do “Completar com o DubLanet”')
        return
      }
      if (!seguras.length) {
        await dublagens.marcarTentativa(c, 'sem-pagina', achado?.pagina?.url || null)
        // auditoria: sem página na wiki, ou página achada sem nenhum ator do elenco reconhecido
        if (!achado || !dublagens.temDublagem(c)) {
          registrarProblemaDublagem({
            id: idAuditoriaObra(c),
            motivo: achado ? 'sem-correspondencia' : 'sem-pagina',
            origem: 'automatica',
            titulo: obra.titulo,
            chave: c,
            pagina: achado?.pagina?.titulo || null,
            url: achado?.pagina?.url || null,
          })
        }
        if (midia.value?.chave === c) ui.avisar(avisoSemImportar(achado, doDublanet))
        return
      }

      const estudiosPagina = achado.resultado.estudios
      const padrao = estudiosPagina.length === 1 ? estudiosPagina[0] : null
      for (const nome of estudiosUsados(seguras, padrao)) await estudiosStore.adicionar(nome)

      // a ficha da página soma à que a obra já tem (outra versão cadastrada à mão não some)
      const { entradas, ficha } = entradasDaImportacao(seguras, padrao, achado.resultado.ficha, dublagens.fichaDe(c))
      const ok = await dublagens.definirLote(
        c,
        entradas,
        obra,
        { fonte: achado.pagina, autoImport: { status: 'importado', pagina: achado.pagina.url }, ficha, revisao: 'automatica', porIdentificar: achado.resultado.porIdentificar },
      )
      if (!ok) throw new Error('gravação recusada')
      resolverProblemaDublagem({ chave: c, pagina: achado.pagina.titulo })
      if (midia.value?.chave === c) {
        const de = achado.pagina?.nome === DUBLANET_NOME ? ' do DubLanet' : ''
        ui.avisar(`Dublagem importada automaticamente${de}: ${seguras.length} ${seguras.length === 1 ? 'ator' : 'atores'} ✓`)
      }
    } catch (erro) {
      console.warn('[Must Watch] Importação automática da dublagem falhou:', erro?.message || erro, erro)
      await dublagens.marcarTentativa(c, 'erro')
      auditoria?.registrarProblemaDublagem({
        id: auditoria.idAuditoriaObra(c), motivo: 'erro', origem: 'automatica', titulo: obra.titulo, chave: c,
        mensagem: erro?.message || String(erro),
      })
      if (midia.value?.chave === c) ui.avisar('Não foi possível buscar a dublagem na wiki agora')
    } finally {
      if (importandoAuto.value === c) importandoAuto.value = null
    }
  }

  /*
   * "Importar de todas as fontes" (admin, menu da aba Elenco; 18/12/2026): sem precisar escolher a fonte.
   *   1. a obra sem nenhuma voz: a importação automática de sempre (a wiki; sem ela, um tópico certo do DubLanet);
   *   2. o DubLanet no servidor, pelo motor do lote (functions/loteManual.js com a chave): TODAS as versões da obra
   *      (1ª dublagem, redublagens…) ou o tópico dela, com as vozes adicionais seguras. Completa, nunca troca.
   * O que é dúvida (parecido, nome corrigido, sem ator) continua no Importar dublagem.
   */
  const importandoTudo = ref(null)
  async function importarDeTodasAsFontes(obra) {
    const c = obra?.chave
    if (!c || importandoTudo.value) return
    if (!(await temCotaOuConfirma())) return
    importandoTudo.value = c
    try {
      if (!dublagens.temDublagem(c)) await importarAutomaticamente(obra)
      if (midia.value?.chave === c) ui.avisar('Procurando todas as dublagens no DubLanet…')
      const { importarObraDoDublanet } = await import('@/repositorios/loteManual')
      const r = await importarObraDoDublanet(c)
      await dublagens.carregar(c, true)
      if (midia.value?.chave === c) ui.avisar(resumoDeTodasAsFontes(r), { icone: r?.feita?.status === 'completado' ? 'ok' : 'aviso' })
    } catch (erro) {
      console.warn('[Must Watch] Importar de todas as fontes:', erro?.message || erro)
      if (midia.value?.chave === c) ui.avisar(`Não deu para buscar no DubLanet agora (${erro?.message || erro})`, { icone: 'aviso' })
    } finally {
      importandoTudo.value = null
    }
  }

  return { importandoAuto, situacaoAuto, importarAutomaticamente, importandoTudo, importarDeTodasAsFontes }
}

