/*
 * "Comparar" no filtro Parecidos (components/admin/ModalCompararDubladores.vue): os dois cadastros lado a
 * lado e as pistas de que são (ou não) a mesma pessoa. Só regra — as obras vêm do índice de cada dublador
 * (dubladores/{id}.obras, já expandido: { chave, titulo, ano, atorId, atorNome, personagem, estudio }).
 *
 * As pistas mais fortes:
 *   - o MESMO papel (mesmo título, mesmo ator) nos dois cadastros → a mesma pessoa cadastrada duas vezes;
 *   - os dois no MESMO título com papéis diferentes → pessoas diferentes (a wiki listou as duas vozes).
 */
import { ehIdLocal } from './pessoaLocal.js'

const anoDe = (o) => Number(String(o?.ano || '').slice(0, 4)) || null

/* uma coluna: quantos títulos, os anos, os estúdios mais frequentes e uma amostra dos títulos */
export function resumoDaColuna(obras = [], { amostra = 6 } = {}) {
  const porTitulo = new Map()
  for (const o of obras) if (o?.chave && !porTitulo.has(o.chave)) porTitulo.set(o.chave, o)
  const anos = [...porTitulo.values()].map(anoDe).filter(Boolean)
  const estudios = new Map()
  for (const o of obras) {
    const e = String(o?.estudio || '').trim()
    if (e) estudios.set(e, (estudios.get(e) || 0) + 1)
  }
  return {
    titulos: porTitulo.size,
    anos: anos.length ? { de: Math.min(...anos), ate: Math.max(...anos) } : null,
    estudios: [...estudios].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([nome, n]) => ({ nome, n })),
    amostra: [...porTitulo.values()].sort((a, b) => (anoDe(b) || 0) - (anoDe(a) || 0)).slice(0, amostra),
  }
}

/*
 * a, b: { id, obras } → {
 *   comuns: [{ chave, titulo, a: papel, b: papel, mesmoPapel }],
 *   sinais: [{ tipo: 'mesma' | 'diferente' | 'neutro', texto }],
 *   palpite: 'mesma' | 'diferente' | 'incerto'
 * }
 */
export function compararDubladores(a, b) {
  const papel = (o) => ({ atorId: o.atorId != null ? String(o.atorId) : '', atorNome: o.atorNome || '', personagem: o.personagem || '' })
  const daB = new Map()
  for (const o of b?.obras || []) {
    if (!o?.chave) continue
    if (!daB.has(o.chave)) daB.set(o.chave, [])
    daB.get(o.chave).push(o)
  }
  // um título em comum conta uma vez (com vários papéis, o par igual — se houver — é o que aparece)
  const daA = new Map()
  for (const o of a?.obras || []) {
    if (!o?.chave || !daB.has(o.chave)) continue
    if (!daA.has(o.chave)) daA.set(o.chave, [])
    daA.get(o.chave).push(o)
  }
  const mesmoPapel = (oa, ob) => {
    const pa = papel(oa)
    const pb = papel(ob)
    // o mesmo ator do elenco; sem ator nos dois (vozes adicionais), o mesmo personagem
    if (pa.atorId || pb.atorId) return Boolean(pa.atorId) && pa.atorId === pb.atorId
    return Boolean(pa.personagem) && pa.personagem === pb.personagem
  }
  const comuns = []
  for (const [chave, dosA] of daA) {
    const dosB = daB.get(chave)
    let par = null
    for (const oa of dosA) for (const ob of dosB) if (!par && mesmoPapel(oa, ob)) par = [oa, ob]
    const [oa, ob] = par || [dosA[0], dosB[0]]
    comuns.push({ chave, titulo: oa.titulo || chave, a: papel(oa), b: papel(ob), mesmoPapel: Boolean(par) })
  }

  const sinais = []
  const mesmo = comuns.filter((c) => c.mesmoPapel)
  const juntos = comuns.filter((c) => !c.mesmoPapel)
  if (mesmo.length) {
    sinais.push({ tipo: 'mesma', texto: `O mesmo papel nos dois cadastros em ${mesmo.length === 1 ? `“${mesmo[0].titulo}”` : `${mesmo.length} títulos`}: é a mesma pessoa cadastrada duas vezes.` })
  }
  if (juntos.length) {
    sinais.push({ tipo: 'diferente', texto: `Os dois no mesmo título com papéis diferentes em ${juntos.length === 1 ? `“${juntos[0].titulo}”` : `${juntos.length} títulos`}: a wiki listou duas vozes.` })
  }
  const ra = resumoDaColuna(a?.obras)
  const rb = resumoDaColuna(b?.obras)
  const estudiosComuns = ra.estudios.filter((e) => rb.estudios.some((x) => x.nome === e.nome)).map((e) => e.nome)
  if (estudiosComuns.length) sinais.push({ tipo: 'neutro', texto: `Trabalham no mesmo estúdio: ${estudiosComuns.join(', ')}.` })
  if (ra.anos && rb.anos && (ra.anos.de > rb.anos.ate + 10 || rb.anos.de > ra.anos.ate + 10)) {
    sinais.push({ tipo: 'neutro', texto: 'As carreiras não se cruzam: mais de 10 anos entre uma e outra.' })
  }
  if (a?.id && b?.id && !ehIdLocal(String(a.id)) && !ehIdLocal(String(b.id))) {
    sinais.push({ tipo: 'neutro', texto: 'Os dois têm cadastro próprio no TMDB (podem ser homônimos, ou o TMDB duplicou).' })
  }

  // a pista que domina (3 para 1) decide: "81 títulos juntos com papéis diferentes" e 1 igual (um coral, um
  // papel dividido) continua sendo duas pessoas
  const palpite = mesmo.length > juntos.length * 3 ? 'mesma' : juntos.length > mesmo.length * 3 ? 'diferente' : 'incerto'
  return { comuns, sinais, palpite }
}
