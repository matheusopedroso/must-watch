/*
  Sessão do dia: sorteia 4 títulos do gênero do dia, respeitando os filtros (a Início em banner, 8).
  Agora a sessão pode trabalhar com filmes, séries ou os dois juntos.
*/
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { descobrir } from '@/services/tmdb/descoberta'
import { useConfigStore } from './config'
import { useHistoricoStore } from './historico'
import { useContaStore } from './conta'
import { agendaAplicada } from '@/utils/agenda'
import { acasoComSemente, guardarSorteio, lerSorteio, sementeDoSorteio } from '@/utils/sorteioDoDia'
import { parametrosDoMomento } from '@/utils/inicio'
import { semOcultos } from '@/utils/naoMostrar'
import { MONETIZACAO_STREAMING } from '@/utils/provedores'

const NOTA_MINIMA = 6.2
const VOTOS_MINIMOS = 250
const anoAtual = new Date().getFullYear()

/* filtros de conteúdo exibidos no topo da Sessão */
export const FILTROS_CONTEUDO = [
  { id: 'todos', rotulo: 'TODOS' },
  { id: 'filme', rotulo: 'FILMES' },
  { id: 'serie', rotulo: 'TV' },
]

/* Classificações editoriais de TV para o mercado brasileiro.
   São uma camada sobre a taxonomia do TMDB e não alteram filmes. */
export const TV_SUBTIPOS_BR = [
  { id: 'todos', rotulo: 'Todas' },
  { id: 'series', rotulo: 'Séries' },
  { id: 'novelas', rotulo: 'Novelas' },
  { id: 'doramas', rotulo: 'Doramas' },
  { id: 'animes', rotulo: 'Animes' },
  { id: 'minisseries', rotulo: 'Minisséries' },
  { id: 'reality', rotulo: 'Reality' },
  { id: 'documentarios', rotulo: 'Documentários' },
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

/*
 * A conta para a semente do sorteio do dia. A Início sorteia antes de a conta terminar de carregar
 * (depois da primeira tela): vale a guardada pela sincronia do histórico (stores/sincroniaHistorico.js).
 */
function uidDaSemente() {
  const uid = useContaStore().usuario?.uid
  if (uid) return uid
  try { return localStorage.getItem('mustwatch:historico-uid') || '' } catch { return '' }
}

function embaralhar(lista, acaso = Math.random) {
  const l = [...lista]
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(acaso() * (i + 1))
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

  const modo = ref('home') // 'home' = Descobrir livre; 'sessao' = antiga Sessão do dia
  const diaSelecionado = ref(new Date().getDay()) // 0 = domingo … 6 = sábado (desta semana)
  const tipoConteudo = ref('todos')
  const tvSubtipo = ref('todos')
  const filtroRapido = ref('sugestao')
  // Início: filtro de momento ("Até 1h30", "Leve"…; utils/inicio.js). Só nesta visita do app.
  const momento = ref(null)
  /* Início em banner (o padrão): não há filtros na tela, então o sorteio de lá ignora os filtros
     extras salvos (gêneros, anos, notas…) — eles continuam valendo na Sessão do dia. O "Só nos
     meus streamings" vale sempre: é preferência do perfil (Ajustes), não filtro da Início.
     Sem o "Sortear novamente" à vista, o banner roda 8 títulos em vez de 4: a busca é a mesma; só
     a arte de cada título (extrasDoCarrossel) custa uma consulta a mais, em cache. */
  const inicioEmBanner = ref(false)
  const QUANTIDADE = { padrao: 4, banner: 8 }
  const quantidade = () => (modo.value === 'home' && inicioEmBanner.value ? QUANTIDADE.banner : QUANTIDADE.padrao)
  const midias = ref([])
  const estado = ref('carregando') // 'carregando' | 'pronto' | 'erro'
  let chaveAtual = '' // identifica o sorteio atual (tipo + dia + gênero + filtros)

  /* ── filtros extras: ficam salvos neste aparelho ── */
  const filtrosExtras = useLocalStorage('mustwatch:filtros-extras', extrasPadrao(), { mergeDefaults: true })
  // Histórico de títulos recentemente sorteados: local, barato e independente do histórico de vistos.
  // Evita repetir o mesmo filme/série em sequência sem criar leituras/escritas no Firestore.
  const sorteadosRecentes = useLocalStorage('mustwatch:sorteados-recentes', [])

  /*
   * Sorteio do dia na Início: guardado no aparelho por combinação de filtros
   * (Todos/Filmes/TV + filtros). Abrir o app de novo no mesmo dia mostra as mesmas
   * sugestões; só "Sortear novamente" ou puxar para atualizar trocam. Vira à meia-noite.
   */
  // v2: o sorteio do dia passou a ter semente (o mesmo em todo aparelho): o de hoje é refeito uma vez
  const sorteiosDoDia = useLocalStorage('mustwatch:sorteio-dia-v2', { dia: '', sorteios: {} }, {
    onError: () => {}, // sem espaço: segue sem guardar
  })
  // regras em utils/sorteioDoDia.js (testadas)
  const lerSorteioDoDia = (chave) => lerSorteio(sorteiosDoDia.value, chave)
  function guardarSorteioDoDia(chave, lista) {
    sorteiosDoDia.value = guardarSorteio(sorteiosDoDia.value, chave, lista)
  }
  const MAX_SORTEADOS_RECENTES = 40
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
    const e = modo.value === 'home' && inicioEmBanner.value ? extrasPadrao() : filtrosExtras.value

    // Gêneros marcados no filtro substituem o gênero do dia (qualquer um deles serve)
    const generosBase = e.generos.length
      ? [...new Set(e.generos.map((g) => generoPara(tipo, g)).filter(Boolean))].join('|')
      : generoPara(tipo, generoId)

    const p = {
      with_genres: generosBase,
      sort_by: 'vote_average.desc',
      'vote_average.gte': NOTA_MINIMA,
      'vote_count.gte': VOTOS_MINIMOS,
    }

    // Camada editorial brasileira de TV. Comma = AND no TMDB; pipe = OR.
    if (tipo === 'serie') {
      const especial = {
        series: { with_type: '4', without_genres: '10766|16|10764|99' },
        novelas: { with_genres: '10766' },
        doramas: { with_genres: '18', with_original_language: 'ko|ja|zh', with_type: '4', without_genres: '16|10766' },
        animes: { with_genres: '16', with_origin_country: 'JP', with_type: '4' },
        minisseries: { with_type: '2' },
        reality: { with_genres: '10764' },
        documentarios: { with_genres: '99' },
      }[tvSubtipo.value]

      if (especial) {
        for (const [campo, valor] of Object.entries(especial)) {
          if (campo === 'with_genres' && p.with_genres && valor) {
            p.with_genres = `${valor},${p.with_genres}`
          } else {
            p[campo] = valor
          }
        }
      }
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

    // momento (Início): soma aos outros filtros; nos limites vale o mais restritivo
    const mom = parametrosDoMomento(momento.value, tipo, { temGeneros: e.generos.length > 0 || Boolean(p.with_genres) })
    if (mom['with_runtime.lte']) teto('with_runtime.lte', mom['with_runtime.lte'])
    if (mom['with_runtime.gte']) piso('with_runtime.gte', mom['with_runtime.gte'])
    if (mom['vote_average.gte']) piso('vote_average.gte', mom['vote_average.gte'])
    if (mom['vote_count.gte']) piso('vote_count.gte', mom['vote_count.gte'])
    if (mom.with_genres) p.with_genres = mom.with_genres
    if (mom.without_genres) p.without_genres = [p.without_genres, mom.without_genres].filter(Boolean).join('|')
    if (mom.certification) Object.assign(p, { certification_country: mom.certification_country, certification: mom.certification })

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
        with_watch_monetization_types: MONETIZACAO_STREAMING,
      })
    }
    return p
  }

  // a agenda passa pelo plano: sem direito a mexer, o sorteio usa a agenda padrão
const generoDoDia = () => (modo.value === 'sessao'
  ? agendaAplicada(config.agenda, useContaStore().plano)[diaSelecionado.value]?.genero
  : null)

  const tiposAtivos = () =>
    tipoConteudo.value === 'todos' ? ['filme', 'serie'] : [tipoConteudo.value]

  /* Cache em memória por filtro: o primeiro sorteio faz poucas chamadas e os seguintes
     reutilizam candidatos já baixados. Só buscamos outra página quando o pool fica curto. */
  const pools = new Map()

  function chavePool(tipo, params) {
    return `${tipo}:${JSON.stringify(params)}`
  }

  /*
   * O acaso da rodada: no 1º sorteio do dia da Início, com semente (a conta + o dia + os filtros:
   * celular e computador tiram os mesmos títulos); nos outros, o de verdade. Ver utils/sorteioDoDia.js.
   */
  let acaso = Math.random
  let semRecentes = false // sorteio do dia: os "sorteados há pouco" são deste aparelho, não entram

  function misturar(lista, comAcaso = acaso) {
    return embaralhar([...lista], comAcaso)
  }

  async function obterPool(tipo, params, minimo = 12, acaso = Math.random) {
    const chave = chavePool(tipo, params)
    let pool = pools.get(chave)

    if (!pool) {
      pool = { itens: [], paginas: new Set(), totalPaginas: 1, carregando: null }
      pools.set(chave, pool)
    }

    const adicionarPagina = async (pagina) => {
      if (pool.paginas.has(pagina)) return
      const resposta = await descobrir(tipo, { ...params, page: pagina })
      pool.paginas.add(pagina)
      pool.totalPaginas = Math.max(pool.totalPaginas, resposta.totalPaginas || 1)
      const existentes = new Set(pool.itens.map((m) => m.chave))
      for (const m of resposta.midias) {
        if (m.poster && !existentes.has(m.chave)) {
          pool.itens.push(m)
          existentes.add(m.chave)
        }
      }
    }

    if (!pool.itens.length) {
      await adicionarPagina(1)
      const maxPag = Math.min(config.filtros.paginasMax || 20, pool.totalPaginas)
      if (maxPag > 1) {
        let pagina = 2 + Math.floor(acaso() * (maxPag - 1))
        if (pool.paginas.has(pagina)) pagina = 2
        await adicionarPagina(pagina)
      }
    }

    const recentes = new Set(semRecentes ? [] : sorteadosRecentes.value)
    const disponiveis = pool.itens.filter((m) => !recentes.has(m.chave))

    if (disponiveis.length < minimo) {
      const maxPag = Math.min(config.filtros.paginasMax || 20, pool.totalPaginas)
      const candidatas = []
      for (let p = 1; p <= maxPag; p++) if (!pool.paginas.has(p)) candidatas.push(p)
      if (candidatas.length) {
        const pagina = candidatas[Math.floor(acaso() * candidatas.length)]
        await adicionarPagina(pagina)
      }
    }

    // "Não me mostre" (gêneros e títulos escondidos) sai do sorteio inteiro, inclusive do
    // fallback lá embaixo — tirar só no fim deixaria o sorteio voltar com menos títulos
    return semOcultos(pool.itens, config.naoMostrar)
  }

  function registrarSorteados(itens) {
    const atuais = itens.map((m) => m.chave).filter(Boolean)
    sorteadosRecentes.value = [...atuais, ...sorteadosRecentes.value]
      .filter((chave, indice, lista) => lista.indexOf(chave) === indice)
      .slice(0, MAX_SORTEADOS_RECENTES)
  }

  function candidatosDisponiveis(itens, evitar = new Set()) {
    const recentes = new Set(semRecentes ? [] : sorteadosRecentes.value)
    return itens.filter((m) => !recentes.has(m.chave) && !evitar.has(m.chave))
  }

  /*
   * `doDia`: o 1º sorteio do dia na Início (garantirSorteio) — com semente, igual em todo aparelho
   * da conta. Sem ele ("Sortear novamente", puxar a tela), o acaso de verdade.
   */
  async function sortear({ doDia = false } = {}) {
    const meu = ++token
    estado.value = 'carregando'
    const generoId = generoDoDia()
    const tipos = tiposAtivos()
    const qtd = quantidade()
    chaveAtual = JSON.stringify({
      modo: modo.value,
      qtd,
      tipoConteudo: tipoConteudo.value,
      tvSubtipo: tipoConteudo.value === 'serie' ? tvSubtipo.value : 'todos',
      params: tipos.map((tipo) => parametros(generoId, tipo)),
    })
    const comSemente = doDia && modo.value === 'home'
    const semente = sementeDoSorteio(uidDaSemente(), chaveAtual)
    // um acaso por tipo: as consultas correm em paralelo e a ordem em que voltam não muda nada
    const acasoDe = (parte) => (comSemente ? acasoComSemente(`${semente}|${parte}`) : Math.random)
    acaso = acasoDe('fim')
    semRecentes = comSemente
    // o pool em memória pode ter vindo de outro sorteio (com outra página): o do dia busca do zero
    if (comSemente) pools.clear()

    try {
      const grupos = await Promise.all(
        tipos.map(async (tipo) => {
          const acasoDoTipo = acasoDe(tipo)
          const pool = await obterPool(tipo, parametros(generoId, tipo), Math.max(12, qtd * 2), acasoDoTipo)
          return { tipo, itens: misturar(pool, acasoDoTipo) }
        }),
      )

      // já assistidos ficam de fora (a pessoa marca "Já vi" e não quer ver de novo no sorteio)
      const evitar = new Set(historico.itens.map((i) => i.chave))
      const porTipo = grupos.map((grupo) => candidatosDisponiveis(grupo.itens, evitar))

      // No modo TODOS, alterna filmes/séries quando os dois grupos têm opções.
      const filas = porTipo.map((lista) => [...lista])
      const resultado = []
      while (resultado.length < qtd && filas.some((fila) => fila.length)) {
        for (const fila of filas) {
          if (fila.length && resultado.length < qtd) resultado.push(fila.shift())
        }
      }

      // Se o histórico recente esgotou o pool, libera títulos antigos aos poucos
      // em vez de travar o sorteio. A janela continua limitada a 40 IDs.
      if (resultado.length < qtd) {
        const fallback = grupos
          .flatMap((grupo) => grupo.itens)
          .filter((m) => !resultado.some((x) => x.chave === m.chave))
        // primeiro os não assistidos; só se faltar, entram os já vistos (melhor que dar erro)
        const naoVistos = fallback.filter((m) => !evitar.has(m.chave))
        const vistos = fallback.filter((m) => evitar.has(m.chave))
        resultado.push(...[...misturar(naoVistos), ...misturar(vistos)].slice(0, qtd - resultado.length))
      }

      if (resultado.length < 2) throw new Error('poucos resultados')
      if (meu !== token) return

      midias.value = resultado.slice(0, qtd)
      registrarSorteados(midias.value)
      if (modo.value === 'home') guardarSorteioDoDia(chaveAtual, midias.value)
      estado.value = 'pronto'
    } catch {
      if (meu === token) estado.value = 'erro'
    }
  }

  /* só sorteia de novo se algo mudou (tipo, dia, gênero, filtros) */
  function garantirSorteio() {
    const esperado = JSON.stringify({
      modo: modo.value,
      qtd: quantidade(),
      tipoConteudo: tipoConteudo.value,
      tvSubtipo: tipoConteudo.value === 'serie' ? tvSubtipo.value : 'todos',
      params: tiposAtivos().map((tipo) => parametros(generoDoDia(), tipo)),
    })
    if (esperado === chaveAtual && estado.value !== 'erro') return
    // Início: se já houve sorteio hoje com estes filtros, mostra o mesmo (sem consulta)
    const salvo = modo.value === 'home' ? lerSorteioDoDia(esperado) : null
    if (salvo?.length) {
      ++token // descarta um sorteio em andamento
      chaveAtual = esperado
      midias.value = salvo
      estado.value = 'pronto'
      return
    }
    // o primeiro do dia: com semente (o mesmo em todo aparelho da conta)
    sortear({ doDia: true })
  }

  const contem = (chave) => midias.value.some((m) => m.chave === chave)

  /*
   * "Já vi" no carrossel: um título para o lugar de outro, do mesmo tipo primeiro (filme por
   * filme), tirado do pool que já está em memória (sem consulta enquanto houver candidatos).
   * Não aplica: a tela prepara a arte antes e chama substituir() (sem o cartão "piscar").
   * Não conta como sorteio. Sem alternativa: null.
   */
  async function candidatoNoLugar(chave) {
    const atual = midias.value.find((m) => m.chave === chave)
    const generoId = generoDoDia()
    const tipos = tiposAtivos().sort((a, b) => Number(b === atual?.tipo) - Number(a === atual?.tipo))
    const evitar = new Set([
      ...midias.value.map((m) => m.chave),
      ...historico.itens.map((i) => i.chave),
    ])
    for (const tipo of tipos) {
      const pool = await obterPool(tipo, parametros(generoId, tipo), 8)
      // primeiro os que não saíram há pouco; se acabarem, qualquer um não assistido
      const opcoes = candidatosDisponiveis(pool, evitar)
      const lista = opcoes.length ? opcoes : pool.filter((m) => !evitar.has(m.chave))
      if (lista.length) return lista[Math.floor(Math.random() * lista.length)]
    }
    return null
  }

  // troca o título (mesma posição) e guarda o sorteio do dia já com a troca
  function substituir(chave, novo) {
    if (!novo || !contem(chave)) return false
    midias.value = midias.value.map((m) => (m.chave === chave ? novo : m))
    registrarSorteados([novo])
    if (modo.value === 'home') guardarSorteioDoDia(chaveAtual, midias.value)
    return true
  }

  return {
    modo,
    definirModo: (novoModo) => {
      modo.value = novoModo === 'sessao' ? 'sessao' : 'home'
      chaveAtual = ''
    },
    sorteadosRecentes,
    diaSelecionado,
    tipoConteudo,
    tvSubtipo,
    filtrosExtras,
    extrasAtivos,
    aplicarExtras,
    limparExtras,
    filtroRapido,
    momento,
    inicioEmBanner,
    midias,
    TV_SUBTIPOS_BR,
    estado,
    sortear,
    garantirSorteio,
    contem,
    candidatoNoLugar,
    substituir,
  }
})
