/* Utilidades compartilhadas por filmes e séries */
import { dataDoDia, diaDaSemana, diaMesOuAno, formatarData, semPonto } from '@/utils/datas'
import { plural } from './numeros.js'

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
    // a duração (minutos; da série, um episódio), para a ordem "Mais curtos primeiro"
    ...(Number(midia.duracao) ? { duracao: Number(midia.duracao) } : {}),
    adicionado: Date.now(),
  }
}

/* "1.234 títulos": a regra fica em utils/numeros.js (daqui para os muitos que já importavam) */
export { plural }

export function formatarDuracao(min) {
  if (!min) return null
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h${m ? ` ${m}min` : ''}` : `${m}min`
}

/* "12 de mar. de 1965" a partir de "1965-03-12"; data incompleta ("1965") volta como veio */
export function dataCurta(data) {
  if (!data) return ''
  const dia = dataDoDia(data)
  return dia ? formatarData(dia, 'dataCurta') : String(data)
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
  return formatarData(ts, 'diaMesAnoAbrev')
}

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
/* dias até a data (0 = hoje, negativo = já passou) */
export function diasAte(iso) {
  const data = dataDoDia(iso)
  if (!data) return null
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return Math.round((data - hoje) / 86400000)
}

/* "Hoje", "Amanhã", "Sexta", "3 de out" */
export function rotuloEstreia(iso) {
  const dias = diasAte(iso)
  if (dias === null) return ''
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Amanhã'
  const data = dataDoDia(iso)
  if (dias > 1 && dias < 7) {
    const semana = diaDaSemana(data)
    return semana.charAt(0).toUpperCase() + semana.slice(1)
  }
  return semPonto(diaMesOuAno(data))
}

/* "T3 · E5" */
export const codigoEpisodio = (e) => (e ? `T${e.temporada} · E${e.episodio}` : '')
