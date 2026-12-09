/*
 * A importação de dublagens em lote ligada às peças de verdade: Dublagem Wiki, TMDB (pela
 * importação de cada página), Firestore e a Auditoria. O motor fica em
 * composables/motorImportacaoLote.js. Ao abrir a tela, retoma o progresso do banco se o
 * navegador o perdeu; ao sair, termina a página atual e para.
 */
import { onBeforeUnmount, onMounted } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { listarPaginasDaCategoria, listarTodasAsDublagens, urlDaPagina } from '@/services/dublagemWiki/api'
import { carregarProgressoLote, paginasJaImportadas, salvarProgressoLote } from '@/repositorios/dublagens/importacao'
import { listarProblemasDublagem } from '@/repositorios/auditoria'
import { importarPaginaDaWiki } from '@/services/importacaoEmLote'
import { idAuditoriaPagina, registrarProblemaDublagem, resolverProblemaDublagem } from '@/services/auditoriaDublagens'
import { criarImportacaoLote } from '@/composables/motorImportacaoLote'
import { criarSimulacaoLote } from '@/composables/simularImportacaoLote'
import { listarNovidades, tipoDaNovidade } from '@/services/novidadesWiki'
import { categoriaPorNome } from '@/utils/importacaoLote'
import { atualizarSePreciso, usoEstimado } from '@/services/usoReal'

export function useImportacaoLote() {
  const dublagens = useDublagensStore()
  const estudios = useEstudiosStore()
  const ui = useUiStore()

  // "Completar com o DubLanet" (chip da tela): depois da wiki, os atores ainda sem voz pelo tópico
  // do DubLanet (services/importacaoEmLote.js). Ligado por padrão; fica neste navegador.
  const completarDublanet = useLocalStorage('mustwatch:lote-completar-dublanet', true)

  const lote = criarImportacaoLote({
    // "Novidades da wiki": as páginas criadas/editadas desde a última vez (services/novidadesWiki.js)
    listarPaginas: (categoria, continuar, ...resto) => {
      const c = categoriaPorNome(categoria)
      if (c.novidades) return listarNovidades(categoria, continuar, ...resto)
      // "Todas as dublagens": as "Dublagens dos anos …", sem os jogos (services/dublagemWiki/api.js)
      if (c.todas) return listarTodasAsDublagens(continuar)
      return listarPaginasDaCategoria(categoria, continuar, ...resto)
    },
    importarPagina: async (pagina, tipo) => importarPaginaDaWiki(pagina, tipo === 'pelaCategoria' ? await tipoDaNovidade(pagina) : tipo, { dublagens, estudios, completarComDublanet: () => completarDublanet.value }),
    urlDaPagina,
    paginasJaImportadas: paginasJaImportadas,
    carregarProgresso: carregarProgressoLote,
    salvarProgresso: salvarProgressoLote,
    listarErros: (opcoes) => listarProblemasDublagem('erro', opcoes),
    registrarProblema: registrarProblemaDublagem,
    resolverProblema: resolverProblemaDublagem,
    idAuditoria: idAuditoriaPagina,
    confirmar: (opcoes) => ui.confirmar({ grupo: 'Importar dublagens', ...opcoes }),
    dormir: (ms) => new Promise((r) => setTimeout(r, ms)),
    // o uso real do projeto hoje (Cloud Monitoring + o que este navegador fez depois): services/usoReal.js
    gravacoesHoje: () => usoEstimado.value.gravacoes,
    leiturasHoje: () => usoEstimado.value.leituras,
    exclusoesHoje: () => usoEstimado.value.exclusoes,
    atualizarUso: atualizarSePreciso,
  })

  /*
   * "Simular": as próximas páginas pela mesma importação, sem gravar nada (composables/simularImportacaoLote.js);
   * o cursor do lote não anda. As páginas lembradas neste navegador ficam de fora, como no lote.
   */
  const simulacao = criarSimulacaoLote({
    dublagens,
    estudios,
    listarPaginas: (categoria, continuar, opcoes) => {
      const c = categoriaPorNome(categoria)
      if (c.novidades) return listarNovidades(categoria, continuar, opcoes)
      if (c.todas) return listarTodasAsDublagens(continuar)
      return listarPaginasDaCategoria(categoria, continuar, opcoes)
    },
    paginasJaImportadas,
    urlDaPagina,
    importarPagina: async (pagina, tipo, contexto) => importarPaginaDaWiki(pagina, tipo === 'pelaCategoria' ? await tipoDaNovidade(pagina) : tipo, contexto),
    usoHoje: () => usoEstimado.value.gravacoes,
    vistas: () => lote.vistas.value || {},
  })
  const simular = () => simulacao.simular(lote.estado.value, lote.categoriaAtual.value.tipo)

  onMounted(lote.retomarDoBanco)
  onBeforeUnmount(() => { lote.interromper(); simulacao.pararSimulacao() })
  return { ...lote, completarDublanet, ...simulacao, simular }
}
