/*
 * Simular a importação em lote: as próximas páginas da categoria, sem gravar NADA.
 *
 * A página passa pela importação de verdade (importarPaginaDaWiki: wiki, TMDB, casamento), mas recebe
 * no lugar dos stores uma versão que só LÊ: a dublagem é montada pela mesma função da gravação real
 * (montarGravacoesDublagem) e contada; o estúdio novo só é anotado. O motor do lote não é usado (ele
 * guarda progresso e auditoria): o cursor, a fila e as páginas vistas ficam como estavam.
 * O "Completar com o DubLanet" fica de fora (ele grava divergências na Auditoria).
 *
 * Custa só leituras: as páginas já importadas (como no lote) e a dublagem de cada obra achada.
 * Regras em utils/simulacaoLote.js.
 */
import { ref } from 'vue'
// a mesma montagem da gravação real (services/firebase/dublagens/obra.js só acrescenta o nome latino do ator)
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { nomesDoEstudio, slugEstudio } from '@/utils/nomeEstudio'
import { PAGINAS_DA_SIMULACAO, anotarPagina, novaSimulacao, resumoDaSimulacao } from '@/utils/simulacaoLote'
import { LIMITE_DA_IMPORTACAO } from '@/utils/franquiaDiaria'
import { linksDasPaginas, paginasNoBanco, podePular } from '@/utils/importacaoLote'

/*
 * deps: { dublagens, estudios (os stores de verdade, só lidos), listarPaginas, paginasJaImportadas, urlDaPagina,
 *         importarPagina(pagina, tipo, contexto), usoHoje() → gravações de hoje, vistas() → páginas lembradas }
 */
export function criarSimulacaoLote(deps) {
  const simulando = ref(false)
  const progresso = ref('')
  const resultado = ref(null)
  let parar = false

  /* a dublagem só lida: o que a importação usa para decidir, e a gravação montada em vez de feita */
  function dublagensSoLeitura(anotar) {
    const d = deps.dublagens
    return {
      carregar: (chave) => d.carregar(chave),
      temDublagem: (chave) => d.temDublagem(chave),
      dubladoresDe: (chave, atorId) => d.dubladoresDe(chave, atorId),
      personagemDe: (chave, atorId) => d.personagemDe(chave, atorId),
      fichaDe: (chave) => d.fichaDe(chave),
      async definirLote(chave, entradas, obra, extras = {}) {
        const { gravacoes } = montarGravacoesDublagem(chave, entradas, obra, extras)
        anotar(gravacoes.map(([caminho]) => caminho))
        return true
      },
    }
  }
  function estudiosSoLeitura(novos) {
    return {
      async adicionar(nome) {
        for (const n of nomesDoEstudio(nome)) {
          if (!deps.estudios.existente(n)) { const id = slugEstudio(n); if (id) novos.add(id) }
        }
        return null
      },
    }
  }

  /* as próximas páginas, como o lote pegaria: a fila guardada, depois o próximo bloco da categoria */
  async function proximasPaginas({ categoria, fila = [], continuar = null, aPartirDe = '' }, maximo) {
    let titulos = [...fila]
    let pageids = {}
    if (titulos.length < maximo * 3) {
      const bloco = await deps.listarPaginas(categoria, continuar, { aPartirDe })
      titulos = [...new Set([...titulos, ...bloco.titulos])]
      pageids = bloco.pageids || {}
    }
    const vistas = deps.vistas?.() || {}
    const pendentes = titulos.filter((t) => !podePular(vistas[t])).slice(0, maximo * 3)
    const links = linksDasPaginas(pendentes, deps.urlDaPagina)
    let noBanco = { pageids: new Set(), urls: new Set() }
    try {
      noBanco = await deps.paginasJaImportadas({ pageids: pendentes.map((t) => pageids[t]).filter(Boolean), urls: [...links.keys()] })
    } catch { /* sem a conferência: simula as que vierem */ }
    const feitas = paginasNoBanco(pendentes, pageids, noBanco, links)
    return pendentes.filter((t) => !feitas.has(t)).slice(0, maximo)
  }

  async function simular(estado, tipo, { maximo = PAGINAS_DA_SIMULACAO } = {}) {
    if (simulando.value) return
    simulando.value = true
    parar = false
    resultado.value = null
    let sim = novaSimulacao()
    try {
      progresso.value = 'Procurando as próximas páginas…'
      const paginas = await proximasPaginas(estado, maximo)
      for (const [i, pagina] of paginas.entries()) {
        if (parar) break
        progresso.value = `Simulando ${i + 1} de ${paginas.length}: ${pagina}`
        let caminhos = []
        const novos = new Set()
        const contexto = {
          dublagens: dublagensSoLeitura((c) => { caminhos = [...caminhos, ...c] }),
          estudios: estudiosSoLeitura(novos),
          completarComDublanet: () => false,
        }
        try {
          const r = await deps.importarPagina(pagina, tipo, contexto)
          sim = anotarPagina(sim, { status: r?.status || 'erro', chave: r?.chave, caminhos, estudios: [...novos] })
        } catch (erro) {
          sim = anotarPagina(sim, { status: 'erro', erro: `${pagina}: ${erro?.message || erro}` })
        }
      }
      resultado.value = { ...resumoDaSimulacao(sim, { usoHoje: deps.usoHoje?.() ?? null, pausaEm: LIMITE_DA_IMPORTACAO }), porStatus: sim.porStatus, erros: sim.erros }
    } finally {
      simulando.value = false
      progresso.value = ''
    }
  }

  return { simulando, progresso, resultado, simular, pararSimulacao: () => { parar = true } }
}
