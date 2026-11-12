/*
 * Leitura do histórico do Trakt.
 *
 * POR QUE NÃO USAMOS MAIS O /sync/watched COMO FONTE PRINCIPAL
 *
 * Ele era o endpoint do app desde o começo, e em julho de 2026 o Trakt mudou duas coisas
 * que o quebraram em silêncio para nós:
 *
 *  1. As temporadas e os episódios DEIXARAM de vir por padrão. Quem quiser precisa pedir
 *     `extended=progress`. O nosso código percorria `linha.seasons`, que passou a vir vazio:
 *     nenhum episódio era importado, e o "Continuar assistindo" ficava sem a data que usa
 *     para ordenar — daí a ordem errada e os episódios faltando.
 *  2. O endpoint virou paginado (100 por página por padrão, teto de 250). Quem não paginasse
 *     passou a receber só os 100 primeiros.
 *
 * Além disso, o /sync/watched é servido de um cache que pode ficar HORAS atrás do que já
 * aparece em /sync/last_activities (trakt/trakt-api#972) — ou seja, sincronizar logo depois
 * de assistir algo podia não trazer nada.
 *
 * O /sync/history não tem nenhum desses problemas: é o registro de reproduções, com a data
 * exata de cada uma, da mais nova para a mais antiga. É exatamente o que o site do Trakt
 * mostra na aba History, que é a ordem que a pessoa reconhece como certa.
 *
 * Este arquivo tem só a parte pura (transformar a resposta em registros). A busca em si,
 * que precisa de token, fica no index.js.
 */

/* data do Trakt em milissegundos; 0 quando não dá para ler */
function timestampMs(valor) {
  if (!valor) return 0
  const ms = Date.parse(valor)
  return Number.isFinite(ms) ? ms : 0
}

const chaveEpisodio = (serieId, temporada, episodio) => `serie:${serieId}:s${temporada}e${episodio}`

/* as reproduções de um filme: sem repetir, da mais velha para a mais nova (a gravada + as novas) */
function juntarReproducoes(...listas) {
  const todas = new Set()
  for (const lista of listas) for (const ms of lista || []) if (Number(ms) > 0) todas.add(Number(ms))
  return [...todas].sort((a, b) => a - b)
}

/*
 * Junta as reproduções do /sync/history no que o app guarda.
 *
 * Uma entrada do histórico é uma REPRODUÇÃO, não um título: quem viu o mesmo filme três
 * vezes tem três entradas. Por isso tudo aqui é `Math.max` — vale a mais recente. Do filme,
 * guardamos também TODAS as reproduções (`reproducoes`, da mais velha para a mais nova): o app
 * mostra "Visto 3 vezes" e a retrospectiva conta cada uma (src/utils/revisoes.js).
 *
 * → {
 *     filmes:    Map<tmdbId, { titulo, ano, imdb, quando, reproducoes: [ms] }>,
 *     series:    Map<serieId, { titulo, ano, imdb, quando }>,
 *     episodios: Map<chave, quando>,
 *     maisRecente: ms da reprodução mais nova (para a próxima sincronização)
 *   }
 */
function agruparHistorico(entradas) {
  const filmes = new Map()
  const series = new Map()
  const episodios = new Map()
  let maisRecente = 0

  for (const entrada of entradas || []) {
    const quando = timestampMs(entrada?.watched_at)
    if (!quando) continue // sem data não dá para ordenar: a entrada não serve para nada aqui
    maisRecente = Math.max(maisRecente, quando)

    if (entrada.type === 'movie') {
      const id = Number(entrada?.movie?.ids?.tmdb || 0)
      if (!id) continue
      const antes = filmes.get(id)
      const reproducoes = juntarReproducoes(antes?.reproducoes, [quando])
      if (antes && antes.quando >= quando) { antes.reproducoes = reproducoes; continue }
      filmes.set(id, {
        titulo: entrada?.movie?.title || `Filme ${id}`,
        ano: Number(entrada?.movie?.year || 0) || null,
        imdb: entrada?.movie?.ids?.imdb || null,
        quando,
        reproducoes,
      })
      continue
    }

    if (entrada.type !== 'episode') continue // 'season' e 'show' não aparecem no history
    const serieId = Number(entrada?.show?.ids?.tmdb || 0)
    const temporada = Number(entrada?.episode?.season)
    const numero = Number(entrada?.episode?.number || 0)
    // temporada 0 (especiais) é válida; episódio 0 não existe
    if (!serieId || !Number.isFinite(temporada) || !numero) continue

    const chave = chaveEpisodio(serieId, temporada, numero)
    if ((episodios.get(chave) || 0) < quando) episodios.set(chave, quando)

    const antes = series.get(serieId)
    if (antes && antes.quando >= quando) continue
    series.set(serieId, {
      titulo: entrada?.show?.title || `Série ${serieId}`,
      ano: Number(entrada?.show?.year || 0) || null,
      imdb: entrada?.show?.ids?.imdb || null,
      quando,
    })
  }

  return { filmes, series, episodios, maisRecente }
}

/*
 * A rede de segurança. O /sync/history guarda as reproduções, mas uma conta que importou
 * a coleção de outro serviço pode ter título marcado como visto SEM nenhuma reprodução
 * registrada. Esses só aparecem no /sync/watched.
 *
 * Então: o que o histórico já trouxe manda sempre (a data dele é exata); o /sync/watched
 * só ACRESCENTA o que faltou. Nunca o contrário — era a data imprecisa dele que embaralhava
 * a lista.
 */
function completarComWatched({ filmes, series, episodios = new Map() }, { filmesWatched = [], seriesWatched = [] } = {}) {
  let acrescentados = 0

  for (const linha of filmesWatched) {
    const id = Number(linha?.movie?.ids?.tmdb || 0)
    const quando = timestampMs(linha?.last_watched_at)
    if (!id || !quando || filmes.has(id)) continue
    filmes.set(id, {
      titulo: linha?.movie?.title || `Filme ${id}`,
      ano: Number(linha?.movie?.year || 0) || null,
      imdb: linha?.movie?.ids?.imdb || null,
      quando,
      semHistorico: true, // data aproximada: veio da coleção, não de uma reprodução
    })
    acrescentados += 1
  }

  for (const linha of seriesWatched) {
    const id = Number(linha?.show?.ids?.tmdb || 0)
    const quando = timestampMs(linha?.last_watched_at)
    if (!id || !quando) continue
    /*
     * Os episódios da coleção (seasons[].episodes[], cada um com a data dele): sem eles, a série
     * importada de outro serviço aparecia no "Continuar assistindo" só como "Série · 2005", sem
     * o próximo episódio. Também só acrescenta: o episódio que o histórico trouxe mantém a data.
     */
    for (const t of Array.isArray(linha?.seasons) ? linha.seasons : []) {
      const temporada = Number(t?.number)
      if (!Number.isFinite(temporada)) continue
      for (const e of Array.isArray(t?.episodes) ? t.episodes : []) {
        const numero = Number(e?.number || 0)
        const quandoEp = timestampMs(e?.last_watched_at) || quando
        const chave = chaveEpisodio(id, temporada, numero)
        if (numero && !episodios.has(chave)) episodios.set(chave, quandoEp)
      }
    }
    if (series.has(id)) continue
    series.set(id, {
      titulo: linha?.show?.title || `Série ${id}`,
      ano: Number(linha?.show?.year || 0) || null,
      imdb: linha?.show?.ids?.imdb || null,
      quando,
      semHistorico: true,
    })
    acrescentados += 1
  }

  return acrescentados
}

/*
 * Até onde pedir ao Trakt. Na sincronização seguinte só interessa o que foi assistido
 * depois da última reprodução conhecida — um segundo a menos, para não perder nada por
 * arredondamento de fuso. Sem marca nenhuma, é a primeira carga e vem tudo.
 */
function inicioDaBusca(ultimaReproducao) {
  const ms = Number(ultimaReproducao || 0)
  if (!ms) return null
  return new Date(ms - 1000).toISOString()
}

/*
 * O que ficou PELA METADE (/sync/playback): o filme que você pausou aos 40 minutos, o
 * episódio que parou no meio. Vale para filme e episódio na mesma resposta.
 *
 * É outra coisa do histórico: o histórico diz o que você TERMINOU, isto diz onde você PAROU.
 * Juntos, dão o sentido literal de "continuar assistindo".
 *
 * Tudo cabe num mapa pequeno (quem tem 50 coisas pausadas já é muito), e é por isso que ele
 * vai para um documento único no Firestore em vez de uma coleção: 1 leitura e 1 gravação,
 * não uma por título.
 *
 * Acima de QUASE_FIM a gente trata como TERMINADO: quem parou aos 97% não parou, acabou —
 * o Trakt mesmo já considera visto a partir de ~80% quando o player avisa o fim. Esses
 * entram no histórico como assistidos e saem da faixa, em vez de ficar ali com a barra
 * quase cheia para sempre.
 *
 * → { emProgresso: { [chave]: { progresso, pausadoEm, tipo, id, temporada, episodio, terminado } },
 *     terminados: [{ tipo, id, temporada, episodio, quando, titulo, ano, imdb }] }
 */
const QUASE_FIM = 95

function agruparProgresso(entradas) {
  const mapa = {}
  const terminados = []

  for (const entrada of entradas || []) {
    const progresso = Number(entrada?.progress || 0)
    const pausadoEm = timestampMs(entrada?.paused_at)
    // 0% é o mesmo que não ter começado; 100% o Trakt já teria tirado da lista
    if (!(progresso > 0) || !pausadoEm) continue

    const terminado = progresso >= QUASE_FIM

    if (entrada.type === 'movie') {
      const id = Number(entrada?.movie?.ids?.tmdb || 0)
      if (!id) continue
      const chave = `filme:${id}`
      if ((mapa[chave]?.pausadoEm || 0) >= pausadoEm) continue
      mapa[chave] = { progresso: Math.round(progresso), pausadoEm, tipo: 'filme', id, terminado }
      if (terminado) {
        terminados.push({
          tipo: 'filme',
          id,
          quando: pausadoEm,
          titulo: entrada?.movie?.title || `Filme ${id}`,
          ano: Number(entrada?.movie?.year || 0) || null,
          imdb: entrada?.movie?.ids?.imdb || null,
        })
      }
      continue
    }

    if (entrada.type !== 'episode') continue
    const serieId = Number(entrada?.show?.ids?.tmdb || 0)
    const temporada = Number(entrada?.episode?.season)
    const numero = Number(entrada?.episode?.number || 0)
    if (!serieId || !Number.isFinite(temporada) || !numero) continue

    /*
     * A chave é a da SÉRIE, não a do episódio: a faixa mostra um card por série, e o que
     * importa nele é "você parou no meio do T2E7". Pausou dois episódios da mesma série?
     * vale o mais recente.
     */
    const chave = `serie:${serieId}`
    if (terminado) {
      terminados.push({
        tipo: 'serie',
        id: serieId,
        temporada,
        episodio: numero,
        quando: pausadoEm,
        titulo: entrada?.show?.title || `Série ${serieId}`,
        ano: Number(entrada?.show?.year || 0) || null,
        imdb: entrada?.show?.ids?.imdb || null,
      })
    }
    if ((mapa[chave]?.pausadoEm || 0) >= pausadoEm) continue
    mapa[chave] = { progresso: Math.round(progresso), pausadoEm, tipo: 'serie', id: serieId, temporada, episodio: numero, terminado }
  }

  return { emProgresso: mapa, terminados }
}

/*
 * Leva o que estava quase no fim para dentro do histórico, como se tivesse sido assistido.
 * Entra pelo mesmo caminho das reproduções (as mesmas listas que a gravação percorre), então
 * não há um segundo jeito de gravar a mesma coisa.
 * A data nunca retrocede: se a pessoa já tinha visto depois, a data antiga do playback é
 * ignorada.
 */
function aplicarTerminados(agrupado, terminados) {
  let aplicados = 0

  for (const t of terminados || []) {
    const dados = { titulo: t.titulo, ano: t.ano, imdb: t.imdb, quando: t.quando }

    if (t.tipo === 'filme') {
      const antes = agrupado.filmes.get(t.id)
      if (antes && antes.quando >= t.quando) continue
      // terminado no meio não é uma reprodução registrada: as do histórico ficam
      agrupado.filmes.set(t.id, { ...dados, reproducoes: antes?.reproducoes || [] })
      aplicados += 1
      continue
    }

    const chave = chaveEpisodio(t.id, t.temporada, t.episodio)
    if ((agrupado.episodios.get(chave) || 0) < t.quando) {
      agrupado.episodios.set(chave, t.quando)
      aplicados += 1
    }
    const antes = agrupado.series.get(t.id)
    if (!antes || antes.quando < t.quando) agrupado.series.set(t.id, dados)
  }

  return aplicados
}

/*
 * Marca de versão deste módulo. Serve para uma coisa só, mas importante: a sonda do admin
 * mostra este valor, e aí dá para saber EM SEGUNDOS se a função que está no ar é a nova ou
 * se o deploy não pegou — em vez de ficar comparando listas e adivinhando.
 * Suba o número sempre que mudar a forma de importar.
 */
const VERSAO = 'historico-2026-10-10b'

/*
 * Assinatura do que está pela metade, para não regravar o documento de playback sem motivo.
 *
 * O documento `configuracoes/playback` é sobrescrito inteiro a cada sincronização — inclusive
 * quando nada mudou, que é o caso comum de quem sincroniza de hora em hora. Comparar o
 * conteúdo custaria uma leitura; esta assinatura cabe no documento de integração, que já é
 * lido e gravado em toda sincronização, então sai de graça.
 *
 * As chaves são ORDENADAS antes de somar: a ordem em que o Trakt devolve as reproduções não é
 * garantida, e sem ordenar o mesmo progresso daria assinaturas diferentes — o contrário do que
 * se quer. Campos que mudam sozinhos (nada aqui) ficariam de fora pelo mesmo motivo.
 */
function assinaturaProgresso(progresso) {
  const chaves = Object.keys(progresso || {}).sort()
  if (!chaves.length) return 'vazio'
  const partes = chaves.map((k) => {
    const p = progresso[k] || {}
    return `${k}:${p.progresso}:${p.pausadoEm}:${p.temporada || ''}:${p.episodio || ''}`
  })
  const texto = partes.join('|')
  // hash simples (djb2): o objetivo é só detectar mudança, não resistir a colisão maliciosa
  let h = 5381
  for (let i = 0; i < texto.length; i += 1) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0
  return `${chaves.length}-${texto.length}-${h.toString(36)}`
}

module.exports = {
  VERSAO,
  assinaturaProgresso,
  agruparHistorico,
  juntarReproducoes,
  agruparProgresso,
  aplicarTerminados,
  QUASE_FIM,
  completarComWatched,
  inicioDaBusca,
  chaveEpisodio,
  timestampMs,
}
