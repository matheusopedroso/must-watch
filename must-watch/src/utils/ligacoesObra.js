/*
 * Registro de identidades das obras (plano claude/plano-registro-de-identidades.md): a página da wiki,
 * o tópico do DubLanet e o anime do AniList/MAL ligados a cada obra. Só regra (app e servidor, via
 * utils/paraServidor.js); testes em tests/ligacoes-obra.test.mjs, com obras reais.
 *
 *   dublagens/{obra}.ligacoes  { wiki?: { pageid, titulo }, dublanet?: { tid }, anilist?: { id, mal? } }
 *     gravado JUNTO com a importação (0 gravações a mais). As obras antigas não precisam de migração:
 *     ligacoesDaObra lê também a `fonte` (o crédito, que continua como está).
 *   indices/ligacoes           { dados: "f238:w12345:d43616 s46260:w99:a20 …", total, porFonte, atualizadoEm }
 *     montado pela rotina de domingo (que já lê todas as obras): 0 leituras a mais. Admin, fechado.
 */
import { tituloDaPaginaWiki } from './fontes.js'
import { idDoTopicoDublanet } from './fichaDublanet.js'

/*
 * A obra da wiki sem o número da página (importações antigas, ~16% numa amostra de 64): entra no índice pelo
 * resumo do título da página (FNV-1a, 7 caracteres) — "u" + resumo. O lote calcula o mesmo do título que tem.
 * O título normalizado como o MediaWiki: "_" = espaço, a 1ª letra maiúscula.
 */
export function tituloWikiNormalizado(titulo) {
  const t = String(titulo || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}
export function resumoDoTituloWiki(titulo) {
  const t = tituloWikiNormalizado(titulo)
  if (!t) return null
  let h = 0x811c9dc5
  for (const c of t) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(36).padStart(7, '0')
}

const positivo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
const ehWiki = (url) => /dublagem\.fandom\.com|wikia/i.test(String(url || ''))
const idAnilist = (url) => positivo((String(url || '').match(/anilist\.co\/anime\/(\d{1,9})/i) || [])[1])

/* a fonte gravada (o crédito) → a ligação dela: { wiki } | { dublanet } | { anilist } | {} */
export function ligacoesDaFonte(fonte) {
  const url = fonte?.url
  if (!url) return {}
  if (ehWiki(url)) {
    const titulo = String(fonte.titulo || tituloDaPaginaWiki(url) || '').slice(0, 300) || null
    const pageid = positivo(fonte.pageid)
    return pageid || titulo ? { wiki: { pageid, titulo } } : {}
  }
  const tid = idDoTopicoDublanet(url)
  if (tid) return { dublanet: { tid } }
  const id = idAnilist(url)
  if (id) return { anilist: { id, mal: null } }
  return {}
}

/* junta ligações: a nova completa a guardada (o pageid que faltava, o tópico novo); nunca apaga */
export function juntarLigacoes(...lista) {
  const saida = {}
  for (const l of lista) {
    for (const [fonte, valor] of Object.entries(l || {})) {
      if (!valor || typeof valor !== 'object') continue
      const atual = saida[fonte] || {}
      const novo = { ...atual }
      for (const [k, v] of Object.entries(valor)) if (v !== null && v !== undefined && v !== '') novo[k] = v
      for (const [k, v] of Object.entries(atual)) if (novo[k] === undefined) novo[k] = v
      saida[fonte] = novo
    }
  }
  return saida
}

/* as ligações de uma obra (o documento de dublagens/): as gravadas + a da fonte, para as antigas */
export const ligacoesDaObra = (dados = {}) => juntarLigacoes(ligacoesDaFonte(dados?.fonte), dados?.ligacoes)

/* "filme:238" + ligações → "f238:w12345:d43616:a20" (sem ligação nenhuma: null) */
export function entradaDasLigacoes(chave, lig = {}) {
  const [tipo, id] = String(chave || '').split(':')
  const num = positivo(id)
  if (!num || !['filme', 'serie'].includes(tipo)) return null
  const partes = [
    lig.wiki?.pageid ? `w${lig.wiki.pageid}` : lig.wiki?.titulo ? `u${resumoDoTituloWiki(lig.wiki.titulo)}` : null,
    lig.dublanet?.tid ? `d${lig.dublanet.tid}` : null,
    lig.anilist?.id ? `a${lig.anilist.id}` : null,
  ].filter(Boolean)
  return partes.length ? [`${tipo[0]}${num}`, ...partes].join(':') : null
}

/*
 * O índice a partir das obras (o que a rotina já leu): docs = [{ id, dados }] ou snapshots do Firestore.
 * → { dados, total, bytes, porFonte: { wiki, dublanet, anilist }, wikiSemPageid }
 *   wikiSemPageid: obras da wiki sem o número da página (importações antigas): entram pelo resumo do título
 */
export function montarIndiceLigacoes(docs = []) {
  const entradas = []
  const porFonte = { wiki: 0, dublanet: 0, anilist: 0 }
  let wikiSemPageid = 0
  for (const d of docs) {
    const dados = (typeof d?.data === 'function' ? d.data() : d?.dados) || {}
    const chave = dados.chave || d?.id
    const lig = ligacoesDaObra(dados)
    if (lig.wiki) { if (lig.wiki.pageid) porFonte.wiki++; else wikiSemPageid++ }
    if (lig.dublanet?.tid) porFonte.dublanet++
    if (lig.anilist?.id) porFonte.anilist++
    const e = entradaDasLigacoes(chave, lig)
    if (e) entradas.push(e)
  }
  entradas.sort()
  const dados = entradas.join(' ')
  return { dados, total: entradas.length, bytes: dados.length, porFonte, wikiSemPageid }
}

/* o índice gravado → os mapas de busca: pageid / tid / anime → chave, e chave → ligações */
export function lerIndiceLigacoes(doc) {
  const porPageid = new Map()
  const porTitulo = new Map() // resumoDoTituloWiki → chave (as da wiki sem o número da página)
  const porTopico = new Map()
  const porAnime = new Map()
  const porChave = new Map()
  for (const e of String(doc?.dados || '').split(' ').filter(Boolean)) {
    const [obra, ...resto] = e.split(':')
    const tipo = obra[0] === 's' ? 'serie' : obra[0] === 'f' ? 'filme' : null
    const id = positivo(obra.slice(1))
    if (!tipo || !id) continue
    const chave = `${tipo}:${id}`
    const lig = {}
    for (const p of resto) {
      if (p[0] === 'u') { lig.wiki = { resumo: p.slice(1) }; porTitulo.set(p.slice(1), chave); continue }
      const n = positivo(p.slice(1))
      if (!n) continue
      if (p[0] === 'w') { lig.wiki = { pageid: n }; porPageid.set(n, chave) }
      if (p[0] === 'd') { lig.dublanet = { tid: n }; porTopico.set(n, chave) }
      if (p[0] === 'a') { lig.anilist = { id: n }; porAnime.set(n, chave) }
    }
    porChave.set(chave, lig)
  }
  return { porPageid, porTitulo, porTopico, porAnime, porChave }
}
