/*
 * A dublagem de uma obra no formato da API privada (v1): /api/v1/{movie|tv}/{tmdbId}/dubbing
 * (cloudflare/borda.js → apiDublagem). Formato pensado para quem já usa o TMDB: o ator original pelo id
 * de pessoa do TMDB (como no "credits" deles), chaves em inglês, e só o que é NOSSO — nada copiado do
 * TMDB (nome de ator/personagem, pôster, foto) e nenhuma foto ou campo interno.
 *   doc: dublagens/{obra} já convertido (camposDoFirestore) · { tipo: 'filme'|'serie', id }
 *   → { id, media_type, updated_at, reviewed, versions, cast, characters, additional_voices, attribution } ou null (sem voz)
 *   characters: os papéis "só o personagem" (sem ator no TMDB): [{ id: 'mw-personagem-…', character, dubbing }]
 * Cada linha diz de onde veio (source), para um parceiro ficar só com o que pode usar; attribution é o
 * mesmo crédito da página (utils/creditoDublagem.js). Design: docs/superpowers/specs/2026-12-21-api-dublagem-design.md
 * Consistência (21/12): a linha sem estúdio herda o das suas versões; cada pessoa sai com UM nome na
 * resposta (o do elenco, que vem da página; a ficha às vezes escreve sem acento).
 * Sem imports com "@": o Worker empacota. Testes em tests/dublagem-para-api.test.mjs.
 */
import { fontesDoCredito } from './creditoDublagem.js'

export const FONTES_DA_API = ['dublagem_wiki', 'dublanet', 'anilist', 'ficha', 'manual']
const FONTE = { wiki: 'dublagem_wiki', dublanet: 'dublanet', anilist: 'anilist', ficha: 'ficha', manual: 'manual' }
const fonteDaLinha = (origem) => FONTE[origem] || 'manual'

const texto = (v) => (v === undefined || v === null || v === '' ? null : String(v))
const lista = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined && x !== '') : [])
const vozDe = (e) => ({ tmdb_id: Number(e?.id) || null, mw_id: e?.id ? null : texto(e?.local), name: texto(e?.nome) })
const temVoz = (e) => Boolean(e && (e.id || e.local) && e.nome)

function versoesDa(doc, citadas) {
  const daFicha = lista(doc?.ficha?.versoes).filter((v) => v?.id).map((v) => ({
    id: String(v.id), studio: texto(v.estudio), director: texto(v.direcao), translator: texto(v.traducao),
    year: Number(v.ano) || null, media: texto(v.midia),
  }))
  const ja = new Set(daFicha.map((v) => v.id))
  const extras = [...new Set(citadas)].filter((id) => !ja.has(id))
    .map((id) => ({ id, studio: null, director: null, translator: null, year: null, media: null }))
  return [...daFicha, ...extras]
}

export function dublagemParaApi(doc, { tipo, id } = {}) {
  if (!doc || typeof doc !== 'object') return null
  const citadas = []
  const dublagemDe = (ator) => lista(ator?.lista).filter(temVoz).map((e) => {
    const versions = lista(e.versoes).map(String)
    citadas.push(...versions)
    return {
      voice_actor: vozDe(e), versions,
      studios: lista(e.estudios).length ? lista(e.estudios).map(String) : (e.estudio ? [String(e.estudio)] : []),
      role: texto(e.papel), note: texto(e.observacao), seasons: lista(e.temporadas), source: fonteDaLinha(e.origem),
    }
  })
  const atores = Object.entries(doc.atores && typeof doc.atores === 'object' ? doc.atores : {})
  const cast = atores
    .filter(([atorId]) => /^\d+$/.test(atorId))
    .map(([atorId, ator]) => ({ id: Number(atorId), dubbing: dublagemDe(ator) }))
    .filter((c) => Number.isInteger(c.id) && c.dubbing.length)
  // "só o personagem" (sem ator no TMDB: pessoaLocal.js): o personagem da dublagem (nosso, da wiki) e as vozes
  const characters = atores
    .filter(([atorId, ator]) => atorId.startsWith('mw-personagem-') && ator?.personagem)
    .map(([atorId, ator]) => ({ id: atorId, character: String(ator.personagem), dubbing: dublagemDe(ator) }))
    .filter((c) => c.dubbing.length)
  const additional_voices = lista(doc.vozesAdicionais).filter(temVoz).map((v) => {
    const versions = lista(v.versoes).map(String)
    citadas.push(...versions)
    return { voice_actor: vozDe(v), versions, note: texto(v.nota), source: fonteDaLinha(v.origem) }
  })
  if (!cast.length && !characters.length && !additional_voices.length) return null

  const versions = versoesDa(doc, citadas)
  const estudioDa = new Map(versions.map((v) => [v.id, v.studio]))
  for (const c of [...cast, ...characters]) {
    for (const d of c.dubbing) {
      if (!d.studios.length) d.studios = [...new Set(d.versions.map((v) => estudioDa.get(v)).filter(Boolean))]
    }
  }
  // um nome por pessoa: o primeiro que aparece no elenco (ou nas vozes adicionais, se só estiver lá)
  const nomes = new Map()
  const chave = (v) => (v.tmdb_id ? `t${v.tmdb_id}` : `m${v.mw_id}`)
  for (const v of [...[...cast, ...characters].flatMap((c) => c.dubbing.map((d) => d.voice_actor)), ...additional_voices.map((x) => x.voice_actor)]) {
    if (!nomes.has(chave(v))) nomes.set(chave(v), v.name)
    v.name = nomes.get(chave(v))
  }

  const origens = [...[...cast, ...characters].flatMap((c) => c.dubbing.map((d) => d.source)), ...additional_voices.map((v) => v.source)]
    .map((s) => Object.keys(FONTE).find((k) => FONTE[k] === s))
  const attribution = fontesDoCredito({ url: doc.fonte?.url || '', nome: doc.fonte?.nome || '', origens })
    .map((f) => ({ source: fonteDaLinha(f.id), name: f.nome, url: f.url, license: f.licenca ? { name: f.licenca.nome, url: f.licenca.url } : null }))
  const quando = Number(doc.alteradaEm || doc.revisao?.em) || 0

  return {
    id: Number(id) || null,
    media_type: tipo === 'serie' ? 'tv' : 'movie',
    updated_at: quando ? new Date(quando).toISOString() : null,
    reviewed: doc.revisao?.status !== 'automatica',
    versions,
    cast,
    characters,
    additional_voices,
    attribution,
  }
}
