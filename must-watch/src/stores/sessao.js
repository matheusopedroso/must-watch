/*
  Sessão do dia: sorteia 4 filmes do gênero do dia, respeitando os filtros.
  Fica numa store (e não na tela) para o sorteio sobreviver à troca de abas
  e para o modal de detalhes conseguir "trocar" um filme sorteado.
*/
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { descobrir } from '@/services/tmdb'
import { useConfigStore } from './config'
import { useHistoricoStore } from './historico'

const NOTA_MINIMA = 6.2
const VOTOS_MINIMOS = 250
const anoAtual = new Date().getFullYear()

/* chips de filtro rápido acima dos pôsteres */
export const FILTROS_RAPIDOS = [
  { id: 'sugestao', rotulo: 'Sugestão do dia', extra: {} },
  {
    id: 'notas',
    rotulo: '★ Melhores notas',
    extra: { 'vote_average.gte': 7.5, 'vote_count.gte': 600 },
  },
  { id: 'classicos', rotulo: 'Clássicos', extra: { 'primary_release_date.lte': '1999-12-31' } },
  { id: 'novos', rotulo: 'Novos', extra: { 'primary_release_date.gte': `${anoAtual - 2}-01-01` } },
]

function embaralhar(lista) {
  const l = [...lista]
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[l[i], l[j]] = [l[j], l[i]]
  }
  return l
}

export const useSessaoStore = defineStore('sessao', () => {
  const config = useConfigStore()
  const historico = useHistoricoStore()

  const diaSelecionado = ref(new Date().getDay()) // 0 = domingo … 6 = sábado (desta semana)
  const filtroRapido = ref('sugestao')
  const midias = ref([])
  const estado = ref('carregando') // 'carregando' | 'pronto' | 'erro'
  let chaveAtual = '' // identifica o sorteio atual (dia + gênero + filtros)
  let token = 0

  /* parâmetros do TMDB a partir do gênero, dos Ajustes e do chip escolhido */
  function parametros(generoId) {
    const f = config.filtros
    const p = {
      with_genres: generoId,
      sort_by: 'vote_average.desc',
      'vote_average.gte': NOTA_MINIMA,
      'vote_count.gte': VOTOS_MINIMOS,
    }
    if (f.anoMin && f.anoMin > 1900) p['primary_release_date.gte'] = `${f.anoMin}-01-01`
    if (f.duracaoMax && f.duracaoMax < 240) p['with_runtime.lte'] = f.duracaoMax
    // o chip vem depois: quando conflita com o filtro de época, o chip vence
    Object.assign(p, FILTROS_RAPIDOS.find((x) => x.id === filtroRapido.value)?.extra)
    if (f.streamingAtivo && f.streamingSelecionados.length) {
      Object.assign(p, {
        with_watch_providers: f.streamingSelecionados.join('|'),
        watch_region: 'BR',
        // só assinatura e grátis — sem isso entram filmes que só dá para alugar
        with_watch_monetization_types: 'flatrate|free|ads',
      })
    }
    return p
  }

  const generoDoDia = () => config.agenda[diaSelecionado.value]?.genero

  /* sorteia uma página aleatória dentro da "profundidade" escolhida nos Ajustes */
  async function paginaAleatoria(params) {
    const primeira = await descobrir('filme', { ...params, page: 1 })
    const maxPag = Math.min(config.filtros.paginasMax || 20, primeira.totalPaginas)
    const pagina = 1 + Math.floor(Math.random() * maxPag)
    const lista = pagina === 1 ? primeira : await descobrir('filme', { ...params, page: pagina })
    return { primeira, lista }
  }

  async function sortear() {
    const meu = ++token
    estado.value = 'carregando'
    const params = parametros(generoDoDia())
    chaveAtual = JSON.stringify(params)
    try {
      const { primeira, lista } = await paginaAleatoria(params)
      let candidatos = lista.midias.filter((m) => m.poster)
      if (candidatos.length < 4) {
        // página com poucos filmes: completa com a primeira página
        const extra = primeira.midias.filter(
          (m) => m.poster && !candidatos.some((c) => c.chave === m.chave),
        )
        candidatos = candidatos.concat(extra)
      }
      if (candidatos.length < 2) throw new Error('poucos resultados')

      // prioriza o que você ainda não viu; só repete assistidos se faltar opção
      const novos = embaralhar(candidatos.filter((m) => !historico.jaAssistiu(m.chave)))
      const vistos = embaralhar(candidatos.filter((m) => historico.jaAssistiu(m.chave)))
      if (meu !== token) return
      midias.value = [...novos, ...vistos].slice(0, 4)
      estado.value = 'pronto'
    } catch {
      if (meu === token) estado.value = 'erro'
    }
  }

  /* só sorteia de novo se algo mudou (dia, gênero, filtros) — trocar de aba não refaz o sorteio */
  function garantirSorteio() {
    if (JSON.stringify(parametros(generoDoDia())) !== chaveAtual || estado.value === 'erro')
      sortear()
  }

  const contem = (chave) => midias.value.some((m) => m.chave === chave)

  /* troca um filme sorteado por outro do mesmo gênero; devolve o novo */
  async function trocar(chave) {
    const params = parametros(generoDoDia())
    const evitar = new Set([
      ...midias.value.map((m) => m.chave),
      ...historico.itens.map((i) => i.chave),
    ])
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const { lista } = await paginaAleatoria(params)
      const opcoes = lista.midias.filter((m) => m.poster && !evitar.has(m.chave))
      if (opcoes.length) {
        const novo = opcoes[Math.floor(Math.random() * opcoes.length)]
        midias.value = midias.value.map((m) => (m.chave === chave ? novo : m))
        return novo
      }
    }
    throw new Error('sem alternativas')
  }

  return { diaSelecionado, filtroRapido, midias, estado, sortear, garantirSorteio, contem, trocar }
})
