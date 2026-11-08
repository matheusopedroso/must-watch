/*
 * Os dados da página do título já no HTML (functions/previaLink.js): a função do servidor busca
 * o título no TMDB e a dublagem no Firestore para montar a página para o Google; agora manda as
 * duas respostas junto, num <script type="application/json" id="dados-iniciais">, e o app abre
 * a página sem pedir de novo (services/dadosIniciais.js). Visitante novo: uma ida ao TMDB e uma
 * leitura do Firestore a menos, antes de qualquer coisa aparecer.
 *
 * O pedido ao TMDB tem de ser EXATAMENTE o do app (services/tmdb/detalhes.js), e a chave é a
 * mesma do cache dele (services/tmdb/cliente.js): os dois lados usam as funções daqui.
 * A resposta vai enxuta (só o que a página usa: sem as centenas de cenas, cartazes e equipe).
 * Só regra (app e servidor, via utils/paraServidor.js); testes em tests/dados-iniciais.test.mjs.
 */
export const ID_DADOS_INICIAIS = 'dados-iniciais'
// o CDN guarda a página por até 1 dia; dados mais velhos que isto o app busca de novo
export const VALIDADE_DADOS_INICIAIS_MS = 12 * 60 * 60 * 1000
const BASE_TMDB = 'https://api.themoviedb.org/3'

/* o pedido dos detalhes completos de um título (o mesmo de detalhes.js) */
export function pedidoDetalhesTmdb(tipo, id) {
  const serie = tipo === 'serie'
  return {
    caminho: `${serie ? 'tv' : 'movie'}/${id}`,
    params: {
      append_to_response: serie
        ? 'credits,aggregate_credits,content_ratings,watch/providers,external_ids,videos,alternative_titles,images,keywords'
        : 'credits,release_dates,watch/providers,videos,alternative_titles,images,keywords',
      // videos: os de pt-BR, do idioma original (en) e os sem idioma; images: as cenas sem texto e as logos pt/en
      include_video_language: 'pt,en,null',
      include_image_language: 'null,pt,en',
    },
  }
}

/* a chave do cache do app para um pedido (o endereço sem a api_key; a mesma montagem de tmdb()) */
export function chaveTmdb(caminho, params = {}, lingua = 'pt-BR') {
  const url = new URL(`${BASE_TMDB}/${caminho}`)
  if (lingua) url.searchParams.set('language', lingua)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }
  return url.toString()
}

const DIRECAO = ['Director', 'Series Director', 'Additional Director']
const ROTEIRO = ['Writer', 'Screenplay', 'Teleplay', 'Story', 'Story by', 'Original Story', 'Adaptation', 'Creator', 'Novel', 'Author']
const DA_EQUIPE = new Set([...DIRECAO, ...ROTEIRO])
const so = (obj, campos) => Object.fromEntries(campos.filter((c) => obj?.[c] !== undefined).map((c) => [c, obj[c]]))
const cenaBoa = (b) => b?.file_path && !b.iso_639_1 && b.width >= 1280 && Math.abs(Number(b.aspect_ratio) - 1.778) < 0.05
const porVotos = (a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0)
const PAISES = ['BR', 'US']

function enxugarCreditos(c) {
  if (!c) return c
  const elenco = (c.cast || []).slice(0, 200).map((p) => ({
    ...so(p, ['id', 'name', 'original_name', 'character', 'profile_path', 'order', 'gender', 'known_for_department', 'popularity', 'total_episode_count', 'episode_count']),
    ...(Array.isArray(p.roles) ? { roles: p.roles.map((r) => so(r, ['character', 'episode_count'])) } : {}),
  }))
  // da equipe, só direção e roteiro (o que a página mostra); o resto é a maior parte da resposta
  const equipe = (c.crew || [])
    .filter((p) => DA_EQUIPE.has(p.job) || (p.jobs || []).some((j) => DA_EQUIPE.has(j.job)))
    .map((p) => ({
      ...so(p, ['id', 'name', 'job', 'department', 'profile_path', 'total_episode_count']),
      ...(Array.isArray(p.jobs) ? { jobs: p.jobs.map((j) => so(j, ['job', 'episode_count'])) } : {}),
    }))
  return { cast: elenco, crew: equipe }
}

/*
 * A resposta do TMDB só com o que a página do título usa. Fora: os cartazes, as cenas que não
 * entram na galeria (com texto, pequenas ou fora de 16:9; das boas, as 12 mais votadas), a equipe
 * técnica além de direção e roteiro, e "onde assistir"/classificação de outros países (o app só
 * usa os dados iniciais com a região Brasil). Funciona igual em filme e série.
 */
export function enxugarDetalhes(d) {
  if (!d || typeof d !== 'object') return d
  const saida = { ...d }
  if (d.credits) saida.credits = enxugarCreditos(d.credits)
  if (d.aggregate_credits) saida.aggregate_credits = enxugarCreditos(d.aggregate_credits)
  if (d.images) {
    saida.images = {
      backdrops: (d.images.backdrops || []).filter(cenaBoa).sort(porVotos).slice(0, 12),
      // as logos em português primeiro (é a que a página prefere: utils/logoTitulo.js), depois as mais votadas
      logos: (d.images.logos || []).filter((l) => l?.file_path)
        .sort((a, b) => Number(b.iso_639_1 === 'pt') - Number(a.iso_639_1 === 'pt') || porVotos(a, b)).slice(0, 12),
      posters: [],
    }
  }
  const dosPaises = (bloco) => (bloco?.results ? { ...bloco, results: bloco.results.filter((r) => PAISES.includes(r.iso_3166_1)) } : bloco)
  if (d.release_dates) saida.release_dates = dosPaises(d.release_dates)
  if (d.content_ratings) saida.content_ratings = dosPaises(d.content_ratings)
  if (d['watch/providers']?.results) {
    saida['watch/providers'] = { results: Object.fromEntries(Object.entries(d['watch/providers'].results).filter(([pais]) => PAISES.includes(pais))) }
  }
  return saida
}

/*
 * O <script> com os dados: { em, tmdb: { [chaveTmdb]: resposta }, dublagens: { [chave]: documento | null } }.
 * null na dublagem = a obra não tem dublagem (o app nem lê). "<" escapado: nada fecha o script.
 */
export function scriptDadosIniciais({ tmdb = {}, dublagens = {}, em = Date.now() } = {}) {
  const json = JSON.stringify({ em, tmdb, dublagens }).replace(/</g, '\\u003c')
  return `<script type="application/json" id="${ID_DADOS_INICIAIS}">${json}</script>`
}

/* o documento da dublagem como o app lê (só os campos da página: nada de escolhas do admin) */
export const dublagemParaHtml = (doc) => (doc ? so(doc, ['chave', 'atores', 'fonte', 'autoImport', 'ficha', 'revisao', 'vozesAdicionais', 'destaque']) : null)
