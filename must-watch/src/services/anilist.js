/*
 * AniList (API GraphQL oficial, gratuita, sem chave; aceita o navegador direto) — os dubladores de
 * anime em português, para o Importar dublagem (regras em utils/fichaAnilist.js).
 *
 *   buscarAnimesNoAnilist(midia)            → candidatos (1 pedido)
 *   lerFichaDoAnilist({ anilist | mal }, { aoAvancar }) → { id, titulo, texto, linhas, portugal }
 *
 * Ritmo: 1 pedido a cada 2 s (o AniList limita por minuto, hoje 30); um 429 espera o Retry-After.
 * Cada página traz 25 personagens: um anime longo (One Piece, ~820) leva ~1 min. O que já foi lido
 * fica guardado na sessão. Nada vai ao banco.
 */
import { candidatosDoAnilist, fichaDosPersonagens } from '@/utils/fichaAnilist'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'

const URL = 'https://graphql.anilist.co'
const INTERVALO = 2000
const MAX_PAGINAS = 60 // 1.500 personagens: mais que isso não existe
let ultimo = 0
const lidos = new Map()

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

async function pedir(query, variables, tentativas = 4) {
  for (let t = 0; t < tentativas; t++) {
    const falta = ultimo + INTERVALO - Date.now()
    if (falta > 0) await esperar(falta)
    ultimo = Date.now()
    const res = await fetch(URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
    })
    if (res.status === 429) {
      await esperar(Math.min(Number(res.headers.get('retry-after')) || 30, 65) * 1000)
      continue
    }
    const json = await res.json().catch(() => null)
    if (!res.ok || json?.errors?.length) {
      const msg = json?.errors?.[0]?.message || `HTTP ${res.status}`
      if (res.status === 404 || /not found/i.test(msg)) return null
      throw new Error(`AniList: ${msg}`)
    }
    return json.data
  }
  throw new Error('AniList: muitos pedidos seguidos, tente daqui a 1 minuto')
}

const Q_BUSCA = `query($q:String){Page(perPage:10){media(search:$q,type:ANIME){id idMal title{romaji english native} format startDate{year}}}}`

/* os animes do título no AniList: pelo título original (o japonês acha melhor) e, sem nada, pelo traduzido */
export async function buscarAnimesNoAnilist(midia) {
  const termos = [...new Set([midia?.tituloOriginal, midia?.titulo].filter(Boolean))]
  for (const q of termos) {
    const d = await pedir(Q_BUSCA, { q })
    const candidatos = candidatosDoAnilist(d?.Page?.media || [], midia)
    if (candidatos.length) return candidatos
  }
  return []
}

const Q_PERSONAGENS = `query($id:Int,$mal:Int,$p:Int){Media(id:$id,idMal:$mal,type:ANIME){id title{romaji} characters(page:$p,perPage:25){pageInfo{hasNextPage} edges{role node{id name{full}} pt:voiceActors(language:PORTUGUESE){name{full} homeTown description} jp:voiceActors(language:JAPANESE){id name{full}}}}}}`

/*
 * Todos os personagens do anime com voz em português → a ficha em texto (utils/fichaAnilist.js).
 *   alvo: { anilist } ou { mal }
 *   aoAvancar(lidos, pagina): para a tela mostrar o andamento
 * → { id, titulo, texto, linhas, portugal } ou null (o anime não existe no AniList)
 */
/*
 * Os seiyuus da ficha → o código deles no TMDB pelo Wikidata (services/wikidata.js; 1 pedido para o anime inteiro):
 * { nome normalizado: tmdbId }, o "atoresConhecidos" do motor (utils/motorDeImportacao.js → montarLinhas).
 */
async function atoresPeloWikidata(seiyuus = {}) {
  const ids = Object.values(seiyuus)
  if (!ids.length) return {}
  const { tmdbDoAnilist } = await import('@/services/wikidata')
  const tmdb = await tmdbDoAnilist(ids)
  return Object.fromEntries(Object.entries(seiyuus).filter(([, id]) => tmdb[id]).map(([nome, id]) => [normalizarNome(nome), tmdb[id]]))
}

export async function lerFichaDoAnilist(alvo, { aoAvancar } = {}) {
  const chave = alvo?.anilist ? `a${alvo.anilist}` : `m${alvo?.mal}`
  if (lidos.has(chave)) return lidos.get(chave)
  const variaveis = alvo?.anilist ? { id: Number(alvo.anilist) } : { mal: Number(alvo?.mal) }
  const edges = []
  let media = null
  for (let p = 1; p <= MAX_PAGINAS; p++) {
    const d = await pedir(Q_PERSONAGENS, { ...variaveis, p })
    if (!d?.Media) return null
    media = d.Media
    edges.push(...(media.characters?.edges || []).map((e) => ({ role: e.role, node: e.node, voiceActors: e.pt || [], japones: e.jp?.[0] || null })))
    aoAvancar?.(edges.length, p)
    if (!media.characters?.pageInfo?.hasNextPage) break
  }
  const ficha = fichaDosPersonagens(edges)
  const r = { id: media.id, titulo: media.title?.romaji || '', personagens: edges.length, ...ficha, atoresConhecidos: await atoresPeloWikidata(ficha.seiyuus) }
  lidos.set(chave, r)
  lidos.set(`a${media.id}`, r)
  return r
}
