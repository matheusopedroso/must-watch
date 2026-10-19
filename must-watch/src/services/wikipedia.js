/*
 * Perfil de dublador pela Wikipédia/Wikidata/Commons (regras em utils/wikidata.js). As três APIs
 * aceitam chamada direta do navegador (origin=*). Usado em "Completar dubladores" depois da
 * Dublagem Wiki, só para os campos que continuaram vazios.
 *   → { foto, creditoFoto, biografia, nascimento, falecimento, localNascimento, situacao, pagina } ou null
 */
import { biografiaDoResumo, creditoDoCommons, escolherEntidade, lerEntidade, licencaLivre } from '@/utils/wikidata'

const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const RESUMO_PT = 'https://pt.wikipedia.org/api/rest_v1/page/summary/'

async function json(base, params, tempo = 12000) {
  const url = new URL(base)
  Object.entries({ format: 'json', origin: '*', ...params }).forEach(([k, v]) => url.searchParams.set(k, v))
  const controle = new AbortController()
  const relogio = setTimeout(() => controle.abort(), tempo)
  try {
    const r = await fetch(url, { signal: controle.signal })
    if (!r.ok) throw new Error(`Wikimedia respondeu ${r.status}`)
    return await r.json()
  } finally {
    clearTimeout(relogio)
  }
}

async function fotoDoCommons(arquivo) {
  const dados = await json(COMMONS, { action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '500' })
  const info = Object.values(dados?.query?.pages || {})[0]?.imageinfo?.[0]
  if (!info || !licencaLivre(info.extmetadata)) return null
  return { foto: info.thumburl || info.url, creditoFoto: creditoDoCommons(info.extmetadata) }
}

export async function buscarPerfilNaWikipedia(nome) {
  const busca = await json(WIKIDATA, { action: 'wbsearchentities', search: nome, language: 'pt', uselang: 'pt', type: 'item', limit: '7' })
  const idsAchados = (busca?.search || []).map((r) => r.id).filter(Boolean)
  if (!idsAchados.length) return null
  const dados = await json(WIKIDATA, {
    action: 'wbgetentities', ids: idsAchados.join('|'), props: 'claims|sitelinks|labels|aliases|descriptions', languages: 'pt|pt-br|en', sitefilter: 'ptwiki',
  })
  const ent = escolherEntidade(Object.values(dados?.entities || {}), nome)
  if (!ent) return null
  const lido = lerEntidade(ent)

  // o local, a biografia e a foto: cada um com a sua consulta, juntas; uma que falhe não derruba as outras
  const [local, resumo, foto] = await Promise.all([
    lido.localId ? json(WIKIDATA, { action: 'wbgetentities', ids: lido.localId, props: 'labels', languages: 'pt|pt-br' }).catch(() => null) : null,
    lido.paginaPt ? fetch(RESUMO_PT + encodeURIComponent(lido.paginaPt.replace(/ /g, '_'))).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
    lido.arquivoFoto ? fotoDoCommons(lido.arquivoFoto).catch(() => null) : null,
  ])
  const rotulos = local?.entities?.[lido.localId]?.labels || {}
  return {
    foto: foto?.foto || null,
    creditoFoto: foto?.creditoFoto || null,
    biografia: biografiaDoResumo(resumo),
    nascimento: lido.nascimento,
    falecimento: lido.falecimento,
    localNascimento: rotulos.pt?.value || rotulos['pt-br']?.value || null,
    situacao: lido.falecimento ? 'falecido' : null,
    pagina: lido.paginaPt
      ? { titulo: lido.paginaPt, url: `https://pt.wikipedia.org/wiki/${encodeURIComponent(lido.paginaPt.replace(/ /g, '_'))}` }
      : { titulo: ent.id, url: `https://www.wikidata.org/wiki/${ent.id}` },
  }
}
