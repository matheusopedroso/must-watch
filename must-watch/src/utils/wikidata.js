/*
 * Perfil de dublador pela Wikipédia e pelo Wikidata (complemento da Dublagem Wiki em "Completar
 * dubladores"): foto do Wikimedia Commons (licença livre), biografia da Wikipédia em português,
 * nascimento, falecimento e local. Aqui só a REGRA — escolher a pessoa certa e ler as respostas;
 * as consultas ficam em services/wikipedia.js. Testes em tests/wikidata.test.mjs.
 *
 * A pessoa certa: com o código do TMDB igual (P4985), quando a pessoa tem TMDB — é exato, e acha
 * também quem o Wikidata marca só como ator ou cantor. Sem TMDB (ou sem o código lá): humana
 * (P31 = Q5), com o nome igual ao rótulo ou a um apelido, e dubladora — ocupação "dublador"
 * (P106 = Q2405480) ou a descrição em português dizendo isso. Homônimo sem esses sinais não entra:
 * melhor não completar do que pôr a foto de outra pessoa.
 *
 * Também lê os links (Instagram, X, IMDb, Wikipédia), que a página do dublador mostra.
 */
const HUMANO = 'Q5'
const DUBLADOR = 'Q2405480'
const BRASIL = 'Q155'
export const PROP_TMDB_PESSOA = 'P4985'

const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const valores = (ent, prop) => (ent?.claims?.[prop] || []).map((c) => c?.mainsnak?.datavalue?.value).filter((v) => v != null)
const ids = (ent, prop) => valores(ent, prop).map((v) => v?.id).filter(Boolean)

const nomesDa = (ent) => [
  ...Object.values(ent?.labels || {}).map((l) => l?.value),
  ...Object.values(ent?.aliases || {}).flat().map((a) => a?.value),
].filter(Boolean).map(normal)

const descricaoPt = (ent) => String(ent?.descriptions?.pt?.value || ent?.descriptions?.['pt-br']?.value || '')
export const ehDublador = (ent) => ids(ent, 'P106').includes(DUBLADOR) || /dublador|dubladora|ator de voz|atriz de voz/i.test(descricaoPt(ent))

/*
 * entre as entidades achadas, a pessoa (ou null): o mesmo código do TMDB, se houver; senão nome
 * igual, humana, dubladora; brasileira na frente
 */
export function escolherEntidade(entidades = [], nome = '', { tmdbId = null } = {}) {
  if (tmdbId) {
    const pelaTmdb = entidades.find((e) => valores(e, PROP_TMDB_PESSOA).map(String).includes(String(tmdbId)))
    if (pelaTmdb) return pelaTmdb
  }
  const alvo = normal(nome)
  if (!alvo) return null
  const candidatas = entidades.filter((e) => ids(e, 'P31').includes(HUMANO) && nomesDa(e).includes(alvo) && ehDublador(e))
  candidatas.sort((a, b) => Number(ids(b, 'P27').includes(BRASIL)) - Number(ids(a, 'P27').includes(BRASIL)))
  return candidatas[0] || null
}

/* "+1966-04-05T00:00:00Z" com precisão de dia → "1966-04-05" (mês ou ano só: nada) */
export function dataDoWikidata(valor) {
  if (!valor?.time || Number(valor.precision) < 11) return null
  const m = String(valor.time).match(/^\+?(\d{4})-(\d{2})-(\d{2})/)
  return m && m[2] !== '00' && m[3] !== '00' ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/* nomes de usuário e códigos: só o que tem cara de válido (vira link na página do dublador) */
const USUARIO = /^[A-Za-z0-9._]{1,40}$/
const CODIGO_IMDB = /^nm\d{5,10}$/

/* os links da pessoa: { instagram, x, imdb, wikipedia } (só os que existem) */
export function linksDaEntidade(ent) {
  const links = {}
  const insta = valores(ent, 'P2003').find((v) => USUARIO.test(v))
  const x = valores(ent, 'P2002').find((v) => USUARIO.test(v))
  const imdb = valores(ent, 'P345').find((v) => CODIGO_IMDB.test(v))
  const pt = ent?.sitelinks?.ptwiki?.title
  if (insta) links.instagram = `https://www.instagram.com/${insta}/`
  if (x) links.x = `https://x.com/${x}`
  if (imdb) links.imdb = `https://www.imdb.com/name/${imdb}/`
  if (pt) links.wikipedia = `https://pt.wikipedia.org/wiki/${encodeURIComponent(pt.replace(/ /g, '_'))}`
  return links
}

/* o que a entidade traz: { wikidata, tmdbId, arquivoFoto, nascimento, falecimento, localId, paginaPt, links } */
export function lerEntidade(ent) {
  return {
    wikidata: /^Q\d+$/.test(String(ent?.id || '')) ? ent.id : null,
    tmdbId: valores(ent, PROP_TMDB_PESSOA)[0] || null,
    arquivoFoto: valores(ent, 'P18')[0] || null,
    nascimento: dataDoWikidata(valores(ent, 'P569')[0]),
    falecimento: dataDoWikidata(valores(ent, 'P570')[0]),
    localId: ids(ent, 'P19')[0] || null,
    paginaPt: ent?.sitelinks?.ptwiki?.title || null,
    links: linksDaEntidade(ent),
  }
}

const semHtml = (t) => String(t || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

/* o crédito da foto do Commons (obrigatório pela licença): "Autor · CC BY-SA 4.0" */
export function creditoDoCommons(extmetadata = {}) {
  const autor = semHtml(extmetadata.Artist?.value).slice(0, 120)
  const licenca = semHtml(extmetadata.LicenseShortName?.value).slice(0, 60)
  return [autor, licenca].filter(Boolean).join(' · ') || null
}
/* licença livre de verdade (o Commons só aceita livres, mas "Fair use" não pode passar) */
export const licencaLivre = (extmetadata = {}) => {
  const l = semHtml(extmetadata.LicenseShortName?.value)
  return Boolean(l) && !/fair use|uso restrito|copyright/i.test(l)
}

/* a página do arquivo no Commons, pelo nome ("Fulano.jpg") */
export const paginaDoCommons = (arquivo) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(String(arquivo).replace(/ /g, '_'))}`

/* a abertura da Wikipédia (resumo da API), sem as sobras: até 5.000 caracteres */
export const biografiaDoResumo = (resumo) => (resumo?.type === 'standard' ? String(resumo.extract || '').trim().slice(0, 5000) || null : null)
