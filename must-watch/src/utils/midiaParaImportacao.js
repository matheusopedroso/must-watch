/*
 * A obra como a importação precisa (o elenco do TMDB, as temporadas, o título e o ano), a partir da resposta
 * do TMDB — a MESMA regra no app (services/tmdb/detalhes.js) e no servidor (functions/completarDublanet.js).
 * O "elenco principal" são os 10 primeiros: é dele que sai o "falta voz" (utils/completudeDublagem.js), então
 * os dois lados têm que separar igual. Série: os primeiros creditados na frente, o resto por episódios
 * (utils/elencoDaSerie.js); o elenco vem inteiro (série longa tem centenas de participações).
 */
import { papelPrincipal, personagemPtBr } from './personagem.js'
import { ordenarElencoDaSerie } from './elencoDaSerie.js'

export const ELENCO_PRINCIPAL = 10
export const MAX_ELENCO = 3000

/* d: a resposta de /movie ou /tv com credits (e aggregate_credits, na série) → { elenco, elencoSecundario } */
export function elencoDoTmdb(d, ehSerie) {
  const cast = ehSerie
    ? ordenarElencoDaSerie(d?.aggregate_credits?.cast || d?.credits?.cast || [])
    : (d?.credits?.cast || [])
  const pessoaElenco = (p) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(p.character || papelPrincipal(p.roles) || null),
    foto: p.profile_path ?? null,
    episodios: ehSerie
      ? Number(p.total_episode_count || p.episode_count || p.roles?.reduce((total, role) => total + Number(role.episode_count || 0), 0) || 0)
      : null,
  })
  return {
    elenco: cast.slice(0, ELENCO_PRINCIPAL).map(pessoaElenco),
    elencoSecundario: cast.slice(ELENCO_PRINCIPAL, MAX_ELENCO).map(pessoaElenco),
  }
}

/* a obra mínima para o motor (utils/motorDeImportacao.js) e para a escolha do tópico do DubLanet */
export function midiaParaImportacao(d, tipo) {
  const ehSerie = tipo === 'serie'
  const data = ehSerie ? d?.first_air_date : d?.release_date
  return {
    chave: `${tipo}:${d?.id}`,
    tipo,
    id: d?.id,
    titulo: ehSerie ? d?.name : d?.title,
    tituloOriginal: ehSerie ? d?.original_name : d?.original_title,
    ano: data ? String(data).slice(0, 4) : null,
    idioma: d?.original_language || null,
    generoIds: (d?.genres || []).map((g) => g.id),
    temporadasDetalhes: ehSerie ? (d?.seasons || []).filter((s) => Number(s.season_number) > 0).map((s) => ({ numero: s.season_number })) : [],
    ...elencoDoTmdb(d, ehSerie),
  }
}
