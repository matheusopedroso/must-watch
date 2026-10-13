/*
 * Versões da dublagem de uma obra (Megassom 1995 · Double Sound 1998 · Delart 2011) e quem
 * dubla em cada uma. A ficha guarda as versões com um `id` estável ('v1', 'v2'…); cada dublador
 * aponta para as dele em `versoes: ['v2', 'v3']` — o que resolve o colspan da wiki de graça
 * (o mesmo dublador nas duas últimas colunas = duas versões).
 * Dublagens salvas antes disso não têm `versoes`: o dublador cai na versão do estúdio dele.
 * Testes em tests/versoes-dublagem.test.mjs.
 */
import { nomesDosEstudios } from '@/utils/estudiosDublagem'

export const MAX_VERSOES_DUBLAGEM = 6
const ID_VALIDO = /^v\d{1,2}$/

/* "Delart - 1ª" / "[[Delart]]" / "DELART" → "delart" (para comparar estúdios) */
const chaveEstudio = (nome) => String(nome || '')
  .split(/\s+-\s+|\s*\(|\s*\//)[0]
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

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

/* as versões de um dublador, limpas: só ids válidos, sem repetir, até o máximo */
export const limparVersoesDoDublador = (lista) => [...new Set((Array.isArray(lista) ? lista : [])
  .filter((id) => ID_VALIDO.test(id)))].slice(0, MAX_VERSOES_DUBLAGEM)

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
  const ordinal = Number((String(cabecalho).match(/(\d+)\s*[ªa°º]?\s*dublagem/i) || [])[1] || 0)
  if (ordinal > 0 && versoes[ordinal - 1]) return versoes[ordinal - 1].id
  if (total === versoes.length) return versoes[indice]?.id || null
  return null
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
