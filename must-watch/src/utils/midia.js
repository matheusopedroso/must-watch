/* Utilidades compartilhadas por filmes e séries */

/* Cada tipo do app e o nome correspondente na API do TMDB */
export const TIPOS = { filme: 'movie', serie: 'tv' }

/*
  Chave única de uma mídia. No TMDB, um filme e uma série podem ter o mesmo id,
  então tudo no app (listas, histórico, favoritos) compara pela chave, nunca só pelo id.
*/
export const chaveDe = (tipo, id) => `${tipo}:${id}`

/* Versão compacta de uma mídia, no formato que é salvo no localStorage */
export function entradaDe(midia) {
  return {
    chave: midia.chave,
    tipo: midia.tipo,
    id: midia.id,
    titulo: midia.titulo,
    ano: midia.ano ?? null,
    poster: midia.poster ?? null,
    // a cena 16:9, para a faixa da Início respeitar o formato escolhido sem consultar nada.
    // Entradas antigas não têm: composables/useCenasDaLista.js busca essas no TMDB.
    fundo: midia.fundo ?? null,
    nota: midia.notaImdb ?? midia.nota ?? null,
    genero: midia.generos?.[0] ?? null,
    imdb: midia.imdb ?? null,
    // as notas que ordenam a lista no plano pago (utils/ordenarLista.js), quando já vieram
    ...(midia.rottenTomatoes !== null && midia.rottenTomatoes !== undefined ? { rt: midia.rottenTomatoes } : {}),
    ...(midia.metacritic !== null && midia.metacritic !== undefined ? { metacritic: midia.metacritic } : {}),
    adicionado: Date.now(),
  }
}

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

export function formatarDuracao(min) {
  if (!min) return null
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h${m ? ` ${m}min` : ''}` : `${m}min`
}

/* "12 de mar. de 1965" a partir de "1965-03-12"; data incompleta ("1965") volta como veio */
export function dataCurta(data) {
  if (!data) return ''
  const [ano, mes, dia] = String(data).split('-').map(Number)
  if (!ano || !mes || !dia) return String(data)
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

/* "12 mar. 1965": a curta sem os "de", para linhas apertadas (episódios: topo e cartões) */
export const dataEnxuta = (data) => dataCurta(data).replaceAll(' de ', ' ')

export function tempoRelativo(ts) {
  if (!ts) return ''
  const dias = Math.floor((Date.now() - ts) / 86400000)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 7) return `há ${dias} dias`
  if (dias < 30) return `há ${Math.floor(dias / 7)} sem`
  return new Date(ts).toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export const chaveData = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/*
  Converte uma entrada salva (lista, histórico) de volta numa mídia "resumida",
  no mesmo formato do serviço — é o que o modal de detalhes mostra enquanto carrega o resto.
*/
export function midiaDeEntrada(e) {
  return {
    chave: e.chave,
    tipo: e.tipo,
    id: e.id,
    titulo: e.titulo,
    ano: e.ano ?? null,
    poster: e.poster ?? null,
    nota: e.nota ? Number(e.nota) : null,
    votos: e.nota ? 999 : 0,
    generos: e.genero ? [e.genero] : [],
    imdb: e.imdb ?? null,
  }
}

/* "3 filmes · 2 séries" (ou só a parte que existir) */
export function resumoTipos(itens) {
  const filmes = itens.filter((i) => i.tipo !== 'serie').length
  const series = itens.length - filmes
  return [filmes && plural(filmes, 'filme', 'filmes'), series && plural(series, 'série', 'séries')]
    .filter(Boolean)
    .join(' · ')
}

/* ── datas de estreia (formato do TMDB: "AAAA-MM-DD") ── */
function dataLocal(iso) {
  const [a, m, d] = String(iso).split('-').map(Number)
  return new Date(a, m - 1, d)
}

/* dias até a data (0 = hoje, negativo = já passou) */
export function diasAte(iso) {
  if (!iso) return null
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return Math.round((dataLocal(iso) - hoje) / 86400000)
}

/* "Hoje", "Amanhã", "Sexta", "3 de out" */
export function rotuloEstreia(iso) {
  const dias = diasAte(iso)
  if (dias === null) return ''
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Amanhã'
  const data = dataLocal(iso)
  if (dias > 1 && dias < 7) {
    const semana = data.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')
    return semana.charAt(0).toUpperCase() + semana.slice(1)
  }
  const mesmoAno = data.getFullYear() === new Date().getFullYear()
  return data
    .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(mesmoAno ? {} : { year: 'numeric' }) })
    .replace('.', '')
}

/* "T3 · E5" */
export const codigoEpisodio = (e) => (e ? `T${e.temporada} · E${e.episodio}` : '')
