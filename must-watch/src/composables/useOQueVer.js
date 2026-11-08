/*
 * "O que ver" (views/OQueVerView.vue): as respostas (guardadas no aparelho, voltam marcadas da
 * próxima vez) e as seções de sugestões. As regras ficam em utils/oQueVer.js.
 *
 * O custo, por resposta:
 *   Do seu Quero ver   nada (já está no aparelho)
 *   Indicações         1 consulta por tipo (filme e/ou série), 2 páginas quando é um tipo só
 *   Porque você viu    1 (as recomendações do último visto; em cache)
 *   Parecidos com      2 (os similares e as recomendações do de maior nota; em cache)
 *   + com idade marcada: 1 consulta leve por título que vai para a tela (as recomendações e as
 *     séries não vêm filtradas pelo TMDB), em cache — só os primeiros que cabem na faixa.
 */
import { computed, reactive, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { descobrir } from '@/services/tmdb/descoberta'
import { codigoDaClassificacao, titulosRelacionados, titulosSimilares } from '@/services/tmdb/relacionados'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useConfigStore } from '@/stores/config'
import { semOcultos } from '@/utils/naoMostrar'
import {
  RESPOSTAS_PADRAO, cabeNaIdade, combina, combinaQueroVer, consultasIndicacoes, idadeMaxima, limpar, respostasValidas,
  sementes, tiposDasRespostas,
} from '@/utils/oQueVer'

const POR_FAIXA = 20
const CONFERIR = 40 // com idade marcada: quantos candidatos conferir por seção

/* de duas listas, uma de cada (filme, série, filme…), para "Tanto faz" não virar só filmes */
const intercalar = (a = [], b = []) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean)

export function useOQueVer() {
  const historico = useHistoricoStore()
  const listas = useListasStore()
  const config = useConfigStore()

  const guardadas = useLocalStorage('mustwatch:o-que-ver', { ...RESPOSTAS_PADRAO })
  const respostas = computed(() => respostasValidas(guardadas.value))
  const jaRespondeu = useLocalStorage('mustwatch:o-que-ver-respondido', false)

  const secoes = reactive({ queroVer: [], indicacoes: [], porque: [], parecido: [] })
  const sementesAtuais = ref({ porque: null, parecido: null })
  const carregando = ref(false)
  const erro = ref(false)
  let rodada = 0

  /* com idade marcada, só fica o que tem classificação conhecida dentro dela */
  async function naIdade(lista, max) {
    if (max === null) return lista
    const candidatos = lista.slice(0, CONFERIR)
    const codigos = await Promise.all(candidatos.map((m) => codigoDaClassificacao(m.tipo, m.id)))
    return candidatos.filter((_, i) => cabeNaIdade(codigos[i], max))
  }

  async function indicacoes(r) {
    const tipos = tiposDasRespostas(r)
    const paginas = tipos.length === 1 ? [1, 2] : [1]
    const porTipo = await Promise.all(tipos.map(async (tipo) => {
      // uma consulta por filtro (série com gênero e palavra-chave: duas), intercaladas sem repetir
      const consultas = consultasIndicacoes(r, tipo)
      const porConsulta = await Promise.all(consultas.map(async (c) => {
        const resp = await Promise.all(paginas.map((page) => descobrir(tipo, { ...c, page }).catch(() => ({ midias: [] }))))
        return resp.flatMap((x) => x.midias)
      }))
      const lista = porConsulta.length > 1 ? intercalar(porConsulta[0], porConsulta[1]) : porConsulta[0]
      // filme: a idade já veio filtrada pelo TMDB (certification.lte); série: confere aqui
      return tipo === 'serie' ? naIdade(lista, idadeMaxima(r)) : lista
    }))
    return intercalar(porTipo[0], porTipo[1])
  }

  async function daSemente(semente, buscar, r) {
    if (!semente) return []
    const lista = (await buscar(semente.tipo, semente.id).catch(() => [])).filter((m) => combina(m, r))
    return naIdade(lista, idadeMaxima(r))
  }

  async function carregar() {
    const r = respostas.value
    const minha = ++rodada
    carregando.value = true
    erro.value = false
    const vistos = new Set(historico.itens.map((i) => i.chave))
    const sem = (lista) => semOcultos(lista, config.naoMostrar)
    const s = sementes(historico.itens, r)
    sementesAtuais.value = s
    // o Quero ver já está aqui: aparece na hora, enquanto o resto carrega
    secoes.queroVer = limpar(sem(listas.queroVer.filter((i) => combinaQueroVer(i, r))), { vistos, max: POR_FAIXA })
    try {
      const [ind, porque, parecido] = await Promise.all([
        indicacoes(r),
        daSemente(s.porque, titulosRelacionados, r),
        // os similares sozinhos, com os filtros, sobram poucos: entram as recomendações do mesmo título
        daSemente(s.parecido, async (tipo, id) => {
          const [similares, recomendados] = await Promise.all([titulosSimilares(tipo, id), titulosRelacionados(tipo, id)])
          return intercalar(similares, recomendados)
        }, r),
      ])
      if (minha !== rodada) return // respondeu de novo no meio: vale a última
      // sem repetir: o que já está numa seção não aparece na de baixo (as de você primeiro)
      const ja = new Set(secoes.queroVer.map((i) => i.chave))
      secoes.porque = limpar(sem(porque), { vistos, ja, max: POR_FAIXA })
      secoes.parecido = limpar(sem(parecido), { vistos, ja, max: POR_FAIXA })
      secoes.indicacoes = limpar(sem(ind), { vistos, ja, max: POR_FAIXA * 2 })
    } catch {
      if (minha === rodada) erro.value = true
    } finally {
      if (minha === rodada) carregando.value = false
    }
  }

  function responder(novas) {
    guardadas.value = respostasValidas(novas)
    jaRespondeu.value = true
    return carregar()
  }

  const vazio = computed(() => !carregando.value && !secoes.queroVer.length && !secoes.indicacoes.length && !secoes.porque.length && !secoes.parecido.length)

  return { respostas, jaRespondeu, secoes, sementes: sementesAtuais, carregando, erro, vazio, carregar, responder }
}
