/*
 * Versões da dublagem de uma obra (Megassom 1995 · Double Sound 1998 · Delart 2011) e quem
 * dubla em cada uma. A ficha guarda as versões com um `id` estável ('v1', 'v2'…); cada dublador
 * aponta para as dele em `versoes: ['v2', 'v3']` — o que resolve o colspan da wiki de graça
 * (o mesmo dublador nas duas últimas colunas = duas versões).
 * Dublagens salvas antes disso não têm `versoes`: o dublador cai na versão do estúdio dele.
 * Testes em tests/versoes-dublagem.test.mjs.
 */
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import { paraComparar, semAcentoMinusculo } from '@/utils/texto'

export const MAX_VERSOES_DUBLAGEM = 6
const ID_VALIDO = /^v\d{1,2}$/

/* "Delart - 1ª" / "[[Delart]]" / "DELART" → "delart" (para comparar estúdios) */
export const chaveEstudio = (nome) => paraComparar(String(nome || '').split(/\s+-\s+|\s*\(|\s*\//)[0])

/*
 * Ids das versões: mantém os que vieram; quem não tem ganha `v<numero>` (o sufixo do infobox
 * da wiki) ou o próximo livre. Nunca repete.
 */
export function comIds(versoes = []) {
  const usados = new Set()
  const livre = () => { let n = 1; while (usados.has(`v${n}`)) n++; return `v${n}` }
  return versoes.map((v) => {
    let id = ID_VALIDO.test(v?.id) && !usados.has(v.id) ? v.id : null
    if (!id && Number(v?.numero) > 0 && !usados.has(`v${Number(v.numero)}`)) id = `v${Number(v.numero)}`
    id ||= livre()
    usados.add(id)
    return { ...v, id }
  })
}

/* ids da ficha importada → ids na ficha final (utils/fichaDublagem.js → juntarFichas); o que não veio sai */
export const trocarIdsDasVersoes = (lista, mapa = {}) => limparVersoesDoDublador((Array.isArray(lista) ? lista : []).map((id) => mapa[id]))

/* as versões de um dublador, limpas: só ids válidos, sem repetir, até o máximo */
export const limparVersoesDoDublador = (lista) => [...new Set((Array.isArray(lista) ? lista : [])
  .filter((id) => ID_VALIDO.test(id)))].slice(0, MAX_VERSOES_DUBLAGEM)

/*
 * O ano da dublagem para o índice do dublador (docs/superpowers/specs/2026-12-18-ano-da-dublagem-design.md):
 * só para quem está numa versão que NÃO é a original (a 1ª da ficha) — a redublagem. Vale o maior ano dessas
 * versões (o 1º ano de 4 dígitos de cada: "2005–2010" → 2005), e só quando passa do lançamento da obra;
 * senão null (o índice fica enxuto e a leitura usa o `ano`).
 *   ids: as versões do dublador (d.versoes) · versoes: [{ id, ano }], a original primeiro · anoObra: '1985' ou '1985-07-03'
 */
const primeiroAno = (texto) => (String(texto || '').match(/\b(1[89]\d{2}|20\d{2})\b/) || [])[1] || null
export function anoDaDublagem(ids = [], versoes = [], anoObra = null) {
  const original = versoes[0]?.id
  const anos = limparVersoesDoDublador(ids)
    .filter((id) => id !== original)
    .map((id) => primeiroAno(versoes.find((v) => v?.id === id)?.ano))
    .filter(Boolean)
  if (!anos.length) return null
  const maior = anos.sort().at(-1)
  const lancamento = primeiroAno(anoObra)
  return !lancamento || maior > lancamento ? maior : null
}

/*
 * As versões da obra para o ano da dublagem: a ficha gravada primeiro (a ordem dela diz qual é a original),
 * depois as que só vieram na importação (o tópico de uma versão do DubLanet manda só a nova). Mesmo id = mesma
 * versão (os ids da importação já são os da ficha final): o ano é o primeiro que houver, nunca se perde.
 */
export function versoesParaOAno(gravadas = [], importadas = []) {
  const porId = new Map()
  for (const v of [...gravadas, ...importadas]) {
    if (!v?.id) continue
    const ja = porId.get(v.id)
    if (!ja) porId.set(v.id, { id: v.id, ano: v.ano || null })
    else if (!ja.ano && v.ano) ja.ano = v.ano
  }
  return [...porId.values()]
}

/*
 * Em que versões este dublador está:
 *   - as que ele aponta (`d.versoes`), quando há;
 *   - com uma versão só, ela;
 *   - senão, as versões do estúdio dele (dublagem salva antes das versões); [] se nenhuma bate.
 */
export function versoesDoDublador(d, versoes = []) {
  const ids = versoes.map((v) => v.id)
  const proprias = limparVersoesDoDublador(d?.versoes).filter((id) => ids.includes(id))
  if (proprias.length) return proprias
  if (versoes.length <= 1) return ids
  const estudios = new Set(nomesDosEstudios(d).map(chaveEstudio).filter(Boolean))
  return versoes.filter((v) => estudios.has(chaveEstudio(v.estudio))).map((v) => v.id)
}

/*
 * A versão de uma coluna de dubladores da tabela da wiki, na ordem:
 *   estúdio do cabeçalho (se só uma versão é dele) → ano no cabeçalho → "2ª dublagem" no
 *   cabeçalho → posição da coluna (quando há uma coluna por versão). Sem certeza, null.
 *   coluna: { indice, total, estudio, cabecalho }
 */
export function versaoDaColuna({ indice = 0, total = 1, estudio = '', cabecalho = '' } = {}, versoes = []) {
  if (versoes.length < 2) return null
  let candidatas = versoes
  const doEstudio = estudio ? versoes.filter((v) => chaveEstudio(v.estudio) === chaveEstudio(estudio)) : []
  if (doEstudio.length === 1) return doEstudio[0].id
  if (doEstudio.length > 1) candidatas = doEstudio
  const ano = (String(cabecalho).match(/\b(19|20)\d{2}\b/) || [])[0]
  const doAno = ano ? candidatas.filter((v) => String(v.ano || '').includes(ano)) : []
  if (doAno.length === 1) return doAno[0].id
  const porNome = versaoPelaOrdem(cabecalho, versoes)
  if (porNome) return porNome
  if (total === versoes.length) return versoes[indice]?.id || null
  return null
}

/* "2ª dublagem" → a 2ª; "redublagem" → a última, se forem só duas; "dublagem original" → a 1ª */
function versaoPelaOrdem(texto, versoes) {
  const t = semAcento(texto)
  const ordinal = Number((t.match(/(\d+)\s*[ªa°º]?\s*(?:dublagem|versao)/) || [])[1] || 0)
  if (ordinal > 0 && versoes[ordinal - 1]) return versoes[ordinal - 1].id
  if (/redublag/.test(t) && versoes.length === 2) return versoes[1].id
  if (/(?:dublagem|versao) original|primeira dublagem/.test(t)) return versoes[0].id
  return null
}

const semAcento = semAcentoMinusculo
const palavras = (t) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
// o que não ajuda a distinguir uma versão da outra ("versão de cinema" x "versão estendida")
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'da', 'de', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'versao', 'dublagem', 'cenas', 'so', 'apenas'])

/*
 * A versão citada na anotação de um dublador, quando a tabela tem uma coluna só para todas as
 * dublagens e quem é de qual vem anotado: "(Delart)", "(1998)", "(2ª dublagem)", "(Redublagem)",
 * "(Versão Estendida)", "(TV Globo)". Na ordem: estúdio de uma versão só → ano → ordem → a
 * mídia/rótulo da versão (todas as palavras que importam da anotação estão na dela).
 *   → { id, so }: `so` = a anotação só dizia a versão (sai da observação, que ficaria repetida)
 *   → null sem certeza (ou com uma versão só)
 */
export function versaoDaAnotacao(nota, versoes = []) {
  if (versoes.length < 2 || !String(nota || '').trim()) return null
  const texto = ` ${palavras(nota).join(' ')} `
  let resto = texto
  const tirar = (trecho) => { resto = resto.replace(` ${trecho} `, ' ') }
  let id = null

  const doEstudio = versoes.filter((v) => {
    const c = chaveEstudio(v.estudio)
    return c && texto.includes(` ${c} `)
  })
  doEstudio.forEach((v) => tirar(chaveEstudio(v.estudio)))
  const candidatas = doEstudio.length ? doEstudio : versoes
  const ano = (texto.match(/ ((?:19|20)\d{2}) /) || [])[1]
  if (ano) tirar(ano)
  const doAno = ano ? candidatas.filter((v) => String(v.ano || '').includes(ano)) : []

  if (doEstudio.length === 1) id = doEstudio[0].id
  else if (doAno.length === 1) id = doAno[0].id
  else id = versaoPelaOrdem(nota, versoes)
  if (id) {
    resto = resto.replace(/ \d+ (?:a )?(?:dublagem|versao) | redublagem | (?:dublagem|versao) original | primeira dublagem /g, ' ')
  } else {
    // a mídia/rótulo da versão: "Versão Estendida" → a de "cenas da Versão Estendida"
    const chaves = palavras(nota).filter((p) => !VAZIAS.has(p))
    const daMidia = chaves.length
      ? versoes.filter((v) => { const m = new Set(palavras(v.midia)); return chaves.every((p) => m.has(p)) })
      : []
    if (daMidia.length !== 1) return null
    return { id: daMidia[0].id, so: false } // o rótulo descreve o trecho: fica na observação
  }
  const sobra = resto.trim().split(' ').filter((p) => p && !VAZIAS.has(p) && p !== 'redublagem')
  return { id, so: !sobra.length }
}

/*
 * O elenco de uma versão: [{ ator, dubladores }] só com quem dubla nela (mantém a ordem).
 *   grupos: [{ ator, dubladores }] (como o DubladoresDestaque monta)
 */
export function elencoDaVersao(grupos = [], versoes = [], idVersao) {
  return grupos
    .map((g) => ({ ...g, dubladores: g.dubladores.filter((d) => versoesDoDublador(d, versoes).includes(idVersao)) }))
    .filter((g) => g.dubladores.length)
}

/*
 * As versões da wiki nas versões já gravadas da obra (o admin pode ter editado a ficha: a ordem
 * e os números podem não bater). Mesmo estúdio → ela (dois do mesmo estúdio: o ano decide);
 * sem estúdio, a mesma posição quando as duas listas têm o mesmo tamanho.
 *   → Map(id da wiki → id gravado); a que não tem par fica de fora
 */
export function mapearVersoes(daWiki = [], gravadas = []) {
  const mapa = new Map()
  daWiki.forEach((v, i) => {
    const doEstudio = gravadas.filter((g) => chaveEstudio(g.estudio) && chaveEstudio(g.estudio) === chaveEstudio(v.estudio))
    let par = doEstudio.length === 1 ? doEstudio[0] : null
    if (doEstudio.length > 1) par = doEstudio.filter((g) => v.ano && String(g.ano || '').includes(String(v.ano)))[0] || null
    // estúdio faltando de um dos lados: a mesma posição (com estúdios diferentes, não é ela)
    const semEstudio = !chaveEstudio(v.estudio) || !chaveEstudio(gravadas[i]?.estudio)
    if (!par && !doEstudio.length && semEstudio && daWiki.length === gravadas.length) par = gravadas[i]
    if (par) mapa.set(v.id, par.id)
  })
  return mapa
}
