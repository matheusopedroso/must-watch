/*
  Sessão do dia: sorteia 4 títulos do gênero do dia, respeitando os filtros.
  Agora a sessão pode trabalhar com filmes, séries ou os dois juntos.
*/
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { descobrir } from '@/services/tmdb'
import { useConfigStore } from './config'
import { useHistoricoStore } from './historico'

const NOTA_MINIMA = 6.2
const VOTOS_MINIMOS = 250
const anoAtual = new Date().getFullYear()

/* filtros de conteúdo exibidos no topo da Sessão */
export const FILTROS_CONTEUDO = [
  { id: 'todos', rotulo: 'TODOS' },
  { id: 'filme', rotulo: 'FILMES' },
  { id: 'serie', rotulo: 'TV' },
]

/* chips de filtro rápido acima dos pôsteres */
export const FILTROS_RAPIDOS = [
  { id: 'sugestao', rotulo: 'Sugestão do dia' },
  { id: 'notas', rotulo: '★ Melhores notas' },
  { id: 'classicos', rotulo: 'Clássicos' },
  { id: 'novos', rotulo: 'Novos' },
]

/* Os ids de gênero do TMDB variam entre filmes e séries. */
const GENEROS_TV = {
  // mesmo id ou equivalente direto
  16: 16, // Animação
  35: 35, // Comédia
  80: 80, // Crime
  99: 99, // Documentário
  18: 18, // Drama
  10751: 10751, // Família
  36: 36, // História
  9648: 9648, // Mistério
  10402: 35, // Música -> Comédia/variedades quando não há gênero musical próprio em TV
  37: 37, // Faroeste
  // equivalentes aproximados para gêneros sem correspondente 1:1 em TV
  28: 10759, // Ação -> Action & Adventure
  12: 10759, // Aventura -> Action & Adventure
  14: 10765, // Fantasia -> Sci-Fi & Fantasy
  27: 10765, // Terror -> Sci-Fi & Fantasy
  878: 10765, // Ficção científica -> Sci-Fi & Fantasy
  53: 9648, // Suspense -> Mystery
  10749: 18, // Romance -> Drama
  10752: 10768, // Guerra -> War & Politics
}

/* Filtros extras (botão de filtro ao lado dos chips) */
export const ANO_INICIAL = 1900
/*
  Classificação etária pelo sistema americano: é o que tem mais títulos
  classificados no TMDB. Filmes (MPA) e séries (TV Parental Guidelines) usam
  códigos diferentes, então cada faixa aponta para os dois.
*/
export const CLASSIFICACOES_ETARIAS = [
  { id: 'livre', rotulo: 'G', idade: 'Livre', filme: ['G'], serie: ['TV-Y', 'TV-Y7', 'TV-G'] },
  { id: 'pg', rotulo: 'PG', idade: '10+', filme: ['PG'], serie: ['TV-PG'] },
  { id: 'pg13', rotulo: 'PG-13', idade: '13+', filme: ['PG-13'], serie: ['TV-14'] },
  { id: 'r', rotulo: 'R', idade: '17+', filme: ['R'], serie: ['TV-MA'] },
  { id: 'nc17', rotulo: 'NC-17', idade: '18+', filme: ['NC-17'], serie: ['TV-MA'] },
]
const CLASSIFICACAO_POR_ID = new Map(CLASSIFICACOES_ETARIAS.map((c) => [c.id, c]))
/* ignora valores antigos (a versão anterior usava a classificação brasileira) */
export const classificacoesValidas = (lista) => (lista || []).filter((id) => CLASSIFICACAO_POR_ID.has(id))
export const EXTRAS_PADRAO = {
  anoMin: ANO_INICIAL,
  anoMax: anoAtual,
  notaMin: 0,
  notaMax: 10,
  generos: [], // ids de gênero de filme (CATALOGO_GENEROS); vazio = gênero do dia
  classificacoes: [], // ids de CLASSIFICACOES_ETARIAS; vazio = qualquer
}
export const extrasPadrao = () => ({ ...EXTRAS_PADRAO, generos: [], classificacoes: [] })

function embaralhar(lista) {
  const l = [...lista]
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[l[i], l[j]] = [l[j], l[i]]
  }
  return l
}

function campoData(tipo, parte) {
  return tipo === 'serie' ? `first_air_date.${parte}` : `primary_release_date.${parte}`
}

function generoPara(tipo, generoId) {
  if (!generoId || tipo !== 'serie') return generoId
  return GENEROS_TV[generoId] ?? null
}

export const useSessaoStore = defineStore('sessao', () => {
  const config = useConfigStore()
  const historico = useHistoricoStore()

  const diaSelecionado = ref(new Date().getDay()) // 0 = domingo … 6 = sábado (desta semana)
  const tipoConteudo = ref('todos')
  const filtroRapido = ref('sugestao')
  const midias = ref([])
  const estado = ref('carregando') // 'carregando' | 'pronto' | 'erro'
  let chaveAtual = '' // identifica o sorteio atual (tipo + dia + gênero + filtros)

  /* ── filtros extras: ficam salvos neste aparelho ── */
  const filtrosExtras = useLocalStorage('mustwatch:filtros-extras', extrasPadrao(), { mergeDefaults: true })
  const anoAlterado = (e) => e.anoMin > ANO_INICIAL || e.anoMax < anoAtual
  const notaAlterada = (e) => e.notaMin > 0 || e.notaMax < 10
  /* quantas categorias de filtro extra estão em uso (número no botão) */
  const extrasAtivos = computed(() => {
    const e = filtrosExtras.value
    return [anoAlterado(e), notaAlterada(e), e.generos.length > 0, classificacoesValidas(e.classificacoes).length > 0].filter(
      Boolean,
    ).length
  })
  function aplicarExtras(novos) {
    filtrosExtras.value = {
      ...extrasPadrao(),
      ...novos,
      generos: [...novos.generos],
      classificacoes: classificacoesValidas(novos.classificacoes),
    }
  }
  function limparExtras() {
    filtrosExtras.value = extrasPadrao()
  }
  let token = 0

  /* parâmetros do TMDB a partir do gênero, dos Ajustes e do chip escolhido */
  function parametros(generoId, tipo) {
    const f = config.filtros
    const e = filtrosExtras.value

    // Gêneros marcados no filtro substituem o gênero do dia (qualquer um deles serve)
    const generos = e.generos.length
      ? [...new Set(e.generos.map((g) => generoPara(tipo, g)).filter(Boolean))].join('|')
      : generoPara(tipo, generoId)

    const p = {
      with_genres: generos,
      sort_by: 'vote_average.desc',
      'vote_average.gte': NOTA_MINIMA,
      'vote_count.gte': VOTOS_MINIMOS,
    }
    // Quando dois filtros mexem no mesmo limite, vale o mais restritivo
    const piso = (campo, valor) => {
      p[campo] = p[campo] == null ? valor : (valor > p[campo] ? valor : p[campo])
    }
    const teto = (campo, valor) => {
      p[campo] = p[campo] == null ? valor : (valor < p[campo] ? valor : p[campo])
    }

    // Ano: a faixa do filtro, se foi mexida; senão, o ano mínimo dos Ajustes
    if (anoAlterado(e)) {
      if (e.anoMin > ANO_INICIAL) piso(campoData(tipo, 'gte'), `${e.anoMin}-01-01`)
      if (e.anoMax < anoAtual) teto(campoData(tipo, 'lte'), `${e.anoMax}-12-31`)
    } else if (f.anoMin && f.anoMin > 1900) {
      p[campoData(tipo, 'gte')] = `${f.anoMin}-01-01`
    }
    if (f.duracaoMax && f.duracaoMax < 240) p['with_runtime.lte'] = f.duracaoMax

    // Nota: a faixa do filtro substitui a nota mínima padrão
    if (notaAlterada(e)) {
      p['vote_average.gte'] = e.notaMin
      if (e.notaMax < 10) p['vote_average.lte'] = e.notaMax
    }

    // Classificação etária americana (qualquer uma das marcadas), com os códigos do tipo certo
    const faixas = classificacoesValidas(e.classificacoes)
    if (faixas.length) {
      const codigos = [...new Set(faixas.flatMap((id) => CLASSIFICACAO_POR_ID.get(id)[tipo === 'serie' ? 'serie' : 'filme']))]
      p.certification_country = 'US'
      p.certification = codigos.join('|')
    }

    if (filtroRapido.value === 'notas') {
      piso('vote_average.gte', 7.5)
      p['vote_count.gte'] = 600
    }
    if (filtroRapido.value === 'classicos') teto(campoData(tipo, 'lte'), '1999-12-31')
    if (filtroRapido.value === 'novos') piso(campoData(tipo, 'gte'), `${anoAtual - 2}-01-01`)

    if (f.streamingAtivo && f.streamingSelecionados.length) {
      Object.assign(p, {
        with_watch_providers: f.streamingSelecionados.join('|'),
        watch_region: 'BR',
        // só assinatura e grátis — sem isso entram títulos que só dá para alugar
        with_watch_monetization_types: 'flatrate|free|ads',
      })
    }
    return p
  }

  const generoDoDia = () => config.agenda[diaSelecionado.value]?.genero

  const tiposAtivos = () =>
    tipoConteudo.value === 'todos' ? ['filme', 'serie'] : [tipoConteudo.value]

  /* sorteia uma página aleatória dentro da "profundidade" escolhida nos Ajustes */
  async function paginaAleatoria(tipo, params) {
    const primeira = await descobrir(tipo, { ...params, page: 1 })
    const maxPag = Math.min(config.filtros.paginasMax || 20, primeira.totalPaginas)
    const pagina = 1 + Math.floor(Math.random() * maxPag)
    const lista = pagina === 1 ? primeira : await descobrir(tipo, { ...params, page: pagina })
    return { primeira, lista }
  }

  async function sortear() {
    const meu = ++token
    estado.value = 'carregando'
    const generoId = generoDoDia()
    const tipos = tiposAtivos()
    chaveAtual = JSON.stringify({ tipoConteudo: tipoConteudo.value, params: tipos.map((tipo) => parametros(generoId, tipo)) })

    try {
      const respostas = await Promise.all(
        tipos.map(async (tipo) => ({ tipo, ...(await paginaAleatoria(tipo, parametros(generoId, tipo))) })),
      )

      let grupos = respostas.map(({ tipo, lista, primeira }) => ({
        tipo,
        itens: embaralhar(lista.midias.filter((m) => m.poster)),
        extras: embaralhar(primeira.midias.filter((m) => m.poster)),
      }))

      // Quando a página sorteada tem poucos itens, completa cada grupo com a primeira página.
      grupos = grupos.map((grupo) => {
        const vistos = new Set(grupo.itens.map((m) => m.chave))
        const itens = [
          ...grupo.itens,
          ...grupo.extras.filter((m) => !vistos.has(m.chave) && vistos.add(m.chave)),
        ]
        return { ...grupo, itens }
      })

      const total = grupos.reduce((soma, grupo) => soma + grupo.itens.length, 0)
      if (total < 2) throw new Error('poucos resultados')

      // No modo TODOS, faz um rodízio entre filmes e séries para que os dois tipos
      // apareçam sempre que houver resultados disponíveis nos dois grupos.
      function balancear(listaPorTipo, limite = 4) {
        const filas = listaPorTipo.map((grupo) => [...grupo])
        const resultado = []
        while (resultado.length < limite && filas.some((fila) => fila.length)) {
          for (const fila of filas) {
            if (fila.length && resultado.length < limite) resultado.push(fila.shift())
          }
        }
        return resultado
      }

      const novosPorTipo = grupos.map((grupo) =>
        grupo.itens.filter((m) => !historico.jaAssistiu(m.chave)),
      )
      const vistosPorTipo = grupos.map((grupo) =>
        grupo.itens.filter((m) => historico.jaAssistiu(m.chave)),
      )
      const novos = balancear(novosPorTipo)
      const vistos = balancear(vistosPorTipo)

      if (meu !== token) return
      midias.value = [...novos, ...vistos].slice(0, 4)
      estado.value = 'pronto'
    } catch {
      if (meu === token) estado.value = 'erro'
    }
  }

  /* só sorteia de novo se algo mudou (tipo, dia, gênero, filtros) */
  function garantirSorteio() {
    const esperado = JSON.stringify({
      tipoConteudo: tipoConteudo.value,
      params: tiposAtivos().map((tipo) => parametros(generoDoDia(), tipo)),
    })
    if (esperado !== chaveAtual || estado.value === 'erro') sortear()
  }

  const contem = (chave) => midias.value.some((m) => m.chave === chave)

  /* troca um título sorteado por outro do gênero e tipo atualmente selecionados */
  async function trocar(chave) {
    const generoId = generoDoDia()
    const tipos = tiposAtivos()
    const evitar = new Set([
      ...midias.value.map((m) => m.chave),
      ...historico.itens.map((i) => i.chave),
    ])

    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const respostas = await Promise.all(
        tipos.map((tipo) => paginaAleatoria(tipo, parametros(generoId, tipo))),
      )
      const opcoes = respostas
        .flatMap(({ lista }) => lista.midias)
        .filter((m) => m.poster && !evitar.has(m.chave))

      if (opcoes.length) {
        const novo = opcoes[Math.floor(Math.random() * opcoes.length)]
        midias.value = midias.value.map((m) => (m.chave === chave ? novo : m))
        return novo
      }
    }
    throw new Error('sem alternativas')
  }

  return {
    diaSelecionado,
    tipoConteudo,
    filtrosExtras,
    extrasAtivos,
    aplicarExtras,
    limparExtras,
    filtroRapido,
    midias,
    estado,
    sortear,
    garantirSorteio,
    contem,
    trocar,
  }
})
