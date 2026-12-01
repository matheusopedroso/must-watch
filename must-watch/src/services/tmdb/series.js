/*
 Séries: resumo, temporadas, episódios, elenco da temporada e participação
 de uma pessoa na série.
*/
import { papelPrincipal, personagemPtBr } from '@/utils/personagem'
import { detalhesEpisodioCache, temporadasCache, tmdb } from './cliente.js'
import { episodioResumo } from './detalhes.js'
import { algumGenerico, nomeDoEpisodio, nomeGenerico } from '@/utils/nomeEpisodio'
import { idiomaAtual } from '@/utils/regiao'

/*
 * O TMDB em inglês, para o nome do episódio que em português é só "Episódio 4" (utils/nomeEpisodio.js).
 * Só consulta quando algum nome é genérico e o app não está em inglês; falhou, segue sem.
 */
const emIngles = () => /^en\b/i.test(idiomaAtual() || '')
async function versaoEmIngles(caminho, params = {}) {
  if (emIngles()) return null
  try {
    return await tmdb(caminho, params, 'en-US')
  } catch {
    return null
  }
}

/* ═══ LISTAGENS ═══ */

/* Resumo leve para a área "Continuar assistindo": não busca elenco, provedores ou OMDb. */
const seriesResumoCache = new Map()

export async function resumoSerie(id) {
  const chave = Number(id)
  if (seriesResumoCache.has(chave)) return seriesResumoCache.get(chave)

  const d = await tmdb(`tv/${chave}`)
  const resumo = {
    id: chave,
    name: d.name || d.original_name || `Série ${chave}`,
    poster_path: d.poster_path || null,
    backdrop_path: d.backdrop_path || null,
    ano: d.first_air_date ? d.first_air_date.slice(0, 4) : null,
    status: d.status || null,
    proximoEpisodio: episodioResumo(d.next_episode_to_air),
    ultimoEpisodio: episodioResumo(d.last_episode_to_air), // faixa "Suas estreias"
    // "quanto falta" no Continuar assistindo (mesma resposta); o episode_run_time está vazio em
    // muitas séries novas no TMDB: aí vale a do último (ou do próximo) episódio
    duracao: Number(d.episode_run_time?.[0]) || Number(d.last_episode_to_air?.runtime) || Number(d.next_episode_to_air?.runtime) || null,
    estreia: d.first_air_date || null, // série ainda não lançada (acompanhada)
    generoIds: (d.genres || []).map((g) => g.id), // mesma resposta: "O que eu quero ver hoje?" filtra pela pegada
    seasons: (d.seasons || []).map((s) => ({
      season_number: Number(s.season_number),
      episode_count: Number(s.episode_count || 0),
      air_date: s.air_date || null,
    })),
  }
  seriesResumoCache.set(chave, resumo)
  return resumo
}

/*
 * Só a duração, em minutos (a ordem "Mais curtos primeiro" das listas): filme = o filme inteiro;
 * série = um episódio. 1 consulta leve ao TMDB, em cache (a da série é a mesma do resumo).
 */
export async function duracaoDoTitulo(tipo, id) {
  if (tipo === 'serie') return (await resumoSerie(id)).duracao
  const d = await tmdb(`movie/${Number(id)}`)
  return Number(d.runtime) || null
}

/* Episódios de uma temporada de série — carregados sob demanda para não pesar a página. */
/*
 * Elenco de uma temporada (quem aparece nela), ordenado por número de episódios.
 * [{ id, nome, personagem, foto, episodios }] — em cache por série/temporada.
 */
const elencoTemporadaCache = new Map()
export async function elencoDaTemporada(serieId, numero) {
  const chave = `${serieId}:${numero}`
  if (elencoTemporadaCache.has(chave)) return elencoTemporadaCache.get(chave)
  const d = await tmdb(`tv/${serieId}/season/${numero}/aggregate_credits`)
  const elenco = (d.cast || []).map((p) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(papelPrincipal(p.roles) || p.character || null),
    foto: p.profile_path ?? null,
    episodios: Number(p.total_episode_count || p.roles?.reduce((t, r) => t + Number(r.episode_count || 0), 0) || 0),
  }))
  elencoTemporadaCache.set(chave, elenco)
  return elenco
}

export async function episodiosDaTemporada(id, numero) {
  const chave = `${id}:${numero}`
  if (temporadasCache.has(chave)) return temporadasCache.get(chave)

  const d = await tmdb(`tv/${id}/season/${numero}`)
  const en = algumGenerico(d.episodes) ? await versaoEmIngles(`tv/${id}/season/${numero}`) : null
  const doEn = new Map((en?.episodes || []).map((e) => [e.episode_number, e]))
  const episodios = (d.episodes || []).map((e) => ({
    id: e.id,
    numero: e.episode_number,
    temporada: e.season_number,
    nome: nomeDoEpisodio(e.name, doEn.get(e.episode_number)?.name, e.episode_number),
    sinopse: e.overview || doEn.get(e.episode_number)?.overview || '', // a de inglês só se já veio pelo nome
    data: e.air_date || null,
    imagem: e.still_path || null,
    nota: e.vote_average ? Number(e.vote_average.toFixed(1)) : null,
    duracao: e.runtime ?? null,
  }))

  temporadasCache.set(chave, episodios)
  return episodios
}

/*
 * As notas de todos os episódios de uma série (o "Notas dos episódios" da página do título):
 * o TMDB devolve várias temporadas inteiras numa consulta só (append_to_response=season/1,…, até
 * 20 por vez), então uma série de 11 temporadas custa UMA consulta, não 11. Em cache por série.
 * → [{ numero, episodios: [{ numero, nome, nota, votos, data }] }]
 */
const notasCache = new Map()
const POR_CONSULTA = 20
export async function notasDosEpisodios(id, numeros = []) {
  const chave = Number(id)
  if (notasCache.has(chave)) return notasCache.get(chave)
  const lista = [...new Set(numeros.map(Number).filter((n) => n > 0))].sort((a, b) => a - b)
  const grupos = []
  for (let i = 0; i < lista.length; i += POR_CONSULTA) grupos.push(lista.slice(i, i + POR_CONSULTA))
  const busca = Promise.all(grupos.map(async (grupo) => {
    const params = { append_to_response: grupo.map((n) => `season/${n}`).join(',') }
    const d = await tmdb(`tv/${chave}`, params)
    const generico = grupo.some((n) => algumGenerico(d[`season/${n}`]?.episodes))
    const en = generico ? await versaoEmIngles(`tv/${chave}`, params) : null
    return grupo.map((n) => ({
      numero: n,
      episodios: (d[`season/${n}`]?.episodes || []).map((e) => ({
        numero: e.episode_number,
        nome: nomeDoEpisodio(e.name, en?.[`season/${n}`]?.episodes?.find((x) => x.episode_number === e.episode_number)?.name, 0),
        nota: e.vote_average ? Number(e.vote_average) : null,
        votos: Number(e.vote_count || 0),
        data: e.air_date || null,
      })),
    }))
  })).then((partes) => partes.flat())
    .catch((erro) => { notasCache.delete(chave); throw erro }) // falhou: deixa tentar de novo
  notasCache.set(chave, busca)
  return busca
}

/*
 * As mesmas notas, do IMDb (plano pago): pela Cloud Function notasImdbEpisodios, que consulta o
 * OMDb e guarda por uma semana no servidor (functions/notasEpisodios.js). Mesmo formato da de
 * cima, sem a contagem de votos. Aqui, cache só da sessão.
 */
const notasImdbCache = new Map()
export async function notasImdbDosEpisodios(imdbId, numeros = []) {
  if (!imdbId) return []
  if (!notasImdbCache.has(imdbId)) {
    const { chamarFuncaoFirebase } = await import('@/services/firebase/base')
    notasImdbCache.set(imdbId, chamarFuncaoFirebase('notasImdbEpisodios', { imdbId, temporadas: numeros })
      .catch((erro) => { notasImdbCache.delete(imdbId); throw erro }))
  }
  return notasImdbCache.get(imdbId)
}

/* Detalhes completos de um episódio — carregados somente quando o usuário abre o episódio. */

/*
  Participação de uma pessoa numa série, em duas etapas (para carregar por aba):

  1) temporadasDaPessoaNaSerie: uma consulta leve por temporada (créditos
     agregados) diz em quais temporadas a pessoa aparece e em quantos episódios.
  2) episodiosDaPessoaNaTemporada: lista os episódios de UMA temporada.
     - Elenco fixo (está em todos os episódios): sai direto, sem mais consultas.
     - Senão, confere os créditos de cada episódio — elenco (cast) E convidados
       (guest_stars); antes só olhava o cast e os convidados sumiam.
*/
const temporadasPessoaCache = new Map()
const episodiosPessoaTemporadaCache = new Map()

const numerosDeTemporada = (temporadas) => [
  ...new Set(
    (temporadas || [])
      .map((t) => Number(typeof t === 'object' ? (t.numero ?? t.season_number) : t))
      .filter((n) => Number.isFinite(n) && n >= 0),
  ),
]

export async function temporadasDaPessoaNaSerie(serieId, temporadas, pessoaId) {
  const sId = Number(serieId)
  const pId = Number(pessoaId)
  const numeros = numerosDeTemporada(temporadas)
  if (!Number.isFinite(sId) || !Number.isFinite(pId) || !numeros.length) return []

  const chave = `${sId}:p${pId}:${numeros.join(',')}`
  if (temporadasPessoaCache.has(chave)) return temporadasPessoaCache.get(chave)

  const resultado = (
    await Promise.all(
      numeros.map(async (temporada) => {
        try {
          const agregado = await tmdb(`tv/${sId}/season/${temporada}/aggregate_credits`)
          const pessoa = (agregado.cast || []).find((p) => Number(p.id) === pId)
          if (!pessoa) return null // não aparece nesta temporada
          return {
            temporada,
            total: Number(pessoa.total_episode_count || 0) || null,
            papeis: (pessoa.roles || []).map((r) => personagemPtBr(r.character)).filter(Boolean),
          }
        } catch {
          // não deu para saber: mantém a aba e confere ao abrir
          return { temporada, total: null, papeis: [] }
        }
      }),
    )
  )
    .filter(Boolean)
    .sort((a, b) => a.temporada - b.temporada)

  temporadasPessoaCache.set(chave, resultado)
  return resultado
}

export async function episodiosDaPessoaNaTemporada(serieId, temporada, pessoaId, info = {}) {
  const sId = Number(serieId)
  const pId = Number(pessoaId)
  const t = Number(temporada)
  const chave = `${sId}:p${pId}:t${t}`
  if (episodiosPessoaTemporadaCache.has(chave)) return episodiosPessoaTemporadaCache.get(chave)

  const episodios = await episodiosDaTemporada(sId, t)
  const papeis = info.papeis || []
  const item = (ep, personagem) => ({
    temporada: t,
    episodio: ep.numero,
    nome: ep.nome,
    data: ep.data || null,
    personagem: personagem || papeis.join(' / ') || null,
  })

  let resultado
  if (info.total && info.total >= episodios.length) {
    resultado = episodios.map((ep) => item(ep)) // elenco fixo da temporada
  } else {
    const encontrados = await Promise.all(
      episodios.map(async (ep) => {
        try {
          const d = await tmdb(`tv/${sId}/season/${t}/episode/${ep.numero}/credits`)
          const pessoa = [...(d.cast || []), ...(d.guest_stars || [])].find((p) => Number(p.id) === pId)
          return pessoa ? item(ep, personagemPtBr(pessoa.character)) : null
        } catch {
          return null
        }
      }),
    )
    resultado = encontrados.filter(Boolean)
  }

  episodiosPessoaTemporadaCache.set(chave, resultado)
  return resultado
}

/* Tudo de uma vez (usado pela aba Elenco da página da série) */
export async function episodiosDaPessoaNaSerie(serieId, temporadas, pessoaId) {
  const lista = await temporadasDaPessoaNaSerie(serieId, temporadas, pessoaId)
  const porTemporada = await Promise.all(
    lista.map((info) => episodiosDaPessoaNaTemporada(serieId, info.temporada, pessoaId, info)),
  )
  return porTemporada.flat()
}

export async function detalhesEpisodio(serieId, temporada, episodio) {
  const sId = Number(serieId)
  const temp = Number(temporada)
  const ep = Number(episodio)
  if (!Number.isFinite(sId) || !Number.isFinite(temp) || !Number.isFinite(ep)) {
    throw new Error('Episódio inválido')
  }

  const chave = `${sId}:s${temp}e${ep}`
  if (detalhesEpisodioCache.has(chave)) return detalhesEpisodioCache.get(chave)

  const d = await tmdb(`tv/${sId}/season/${temp}/episode/${ep}`, {
    append_to_response: 'credits,external_ids,images', // images: galeria do topo no celular
  })

  // sem sinopse ou com o nome genérico ("Episódio 4"): a versão em inglês completa os dois
  const en = !d.overview || nomeGenerico(d.name) ? await versaoEmIngles(`tv/${sId}/season/${temp}/episode/${ep}`) : null
  const sinopse = d.overview || en?.overview || ''

  /*
   * O TMDB separa o elenco de um episódio em `cast` e `guest_stars`.
   * Antes usávamos somente `cast`, o que fazia episódios de séries parecerem
   * ter pouquíssimas pessoas. Mantemos as categorias separadas para a UI,
   * sem fazer uma segunda chamada à API.
   *
   * O endpoint de créditos do episódio não expõe uma categoria formal
   * chamada "extras". Por isso, não inventamos uma classificação: a aba
   * Extras só será exibida quando o TMDB fornecer esse grupo no futuro.
   */
  const normalizarPessoaElenco = (p, ordemPadrao = 9999) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(p.character || papelPrincipal(p.roles) || null),
    foto: p.profile_path || null,
    ordem: Number.isFinite(Number(p.order)) ? Number(p.order) : ordemPadrao,
  })

  const normalizarGrupoElenco = (lista) => {
    const vistas = new Set()
    return (lista || [])
      .filter((p) => p?.id && p?.name)
      .map((p) => normalizarPessoaElenco(p))
      .filter((p) => !vistas.has(p.id) && vistas.add(p.id))
      .sort((a, b) => a.ordem - b.ordem)
      .map(({ ordem, ...p }) => p)
  }

  const elencoPrincipal = normalizarGrupoElenco(d.credits?.cast || [])
  const convidados = normalizarGrupoElenco(d.credits?.guest_stars || [])

  // O TMDB não fornece "extras" como grupo separado nesse endpoint.
  const extras = []

  // Mantém `elenco` para compatibilidade com qualquer consumidor antigo.
  const elenco = [...elencoPrincipal, ...convidados, ...extras]
    .filter((p, index, lista) => lista.findIndex((x) => x.id === p.id) === index)

  const creditos = (d.credits?.crew || [])
    .filter((p) => p?.id && p?.name)
    .map((p) => ({
      id: p.id,
      nome: p.name,
      trabalho: p.job || p.department || '',
    }))

  const direcaoVistas = new Set()
  const direcao = creditos
    .filter((p) => /director/i.test(p.trabalho))
    .filter((p) => !direcaoVistas.has(p.id) && direcaoVistas.add(p.id))
    .map((p) => ({ id: p.id, nome: p.nome }))

  const roteiroVistas = new Set()
  const roteiristas = creditos
    .filter((p) => /writer|screenplay|story|teleplay/i.test(p.trabalho))
    .filter((p) => !roteiroVistas.has(p.id) && roteiroVistas.add(p.id))
    .map((p) => ({ id: p.id, nome: p.nome, trabalho: p.trabalho }))

  const outrasCenas = (d.images?.stills || [])
    .filter((x) => x.file_path && x.file_path !== d.still_path)
    .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))
    .map((x) => x.file_path)
  const resultado = {
    // galeria do topo (celular): a imagem principal e as outras do episódio, as mais votadas
    cenas: [d.still_path, ...outrasCenas.slice(0, 7)].filter(Boolean),
    // seção "Imagens": até 10 (a principal e as mais votadas)
    galeria: [d.still_path, ...outrasCenas].filter(Boolean).slice(0, 10),
    id: d.id,
    serieId: sId,
    temporada: temp,
    episodio: ep,
    nome: nomeDoEpisodio(d.name, en?.name, ep),
    sinopse,
    data: d.air_date || null,
    duracao: d.runtime ?? null,
    nota: d.vote_average ? Number(d.vote_average.toFixed(1)) : null,
    imagem: d.still_path || null,
    imdb: d.external_ids?.imdb_id || null,
    elenco,
    elencoPrincipal,
    convidados,
    extras,
    direcao,
    roteiristas,
  }

  detalhesEpisodioCache.set(chave, resultado)
  return resultado
}
