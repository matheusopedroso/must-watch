/*
 * "A voz que mais te acompanhou": quem dublou cada obra (indices/vozesDasObras, montado pela
 * rotina semanal em functions/vozes.js) cruzado com o histórico da pessoa, no aparelho.
 * Testes em tests/vozes.test.mjs (inclusive que o app e o servidor montam o mesmo índice).
 *
 *   índice lido: { ids: ["7339", "mw-fulano", …], obras: { "f603": [0, 12], … } }
 *   chave curta: "filme:603" → "f603", "serie:1399" → "s1399"
 */
const PREFIXO = { filme: 'f', serie: 's' }
const TIPO = { f: 'filme', s: 'serie' }
const ALVO_BYTES = 800_000

export function chaveCurta(chave) {
  const [tipo, id] = String(chave || '').split(':')
  return PREFIXO[tipo] && /^\d+$/.test(id || '') ? `${PREFIXO[tipo]}${id}` : null
}
export function chaveLonga(curta) {
  const tipo = TIPO[String(curta || '')[0]]
  return tipo ? `${tipo}:${String(curta).slice(1)}` : null
}

// FNV-1a 32 bits: estável entre execuções (o mesmo de functions/vozes.js)
export function hashTexto(texto) {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0
  return h
}
export const parteDaObra = (curta, partes) => (partes > 1 ? hashTexto(curta) % partes : 0)

/* as partes que têm alguma das obras pedidas (quase sempre só a 0) */
export const partesNecessarias = (curtas, partes) => [...new Set(curtas.map((c) => parteDaObra(c, partes)))].sort((a, b) => a - b)

/*
 * O índice, a partir dos documentos de dubladores/ — igual ao do servidor (functions/vozes.js),
 * para o admin poder gerar na hora em "Atualizar índices", sem esperar o domingo.
 */
export function montarVozesDasObras(docs = [], agora = Date.now(), alvo = ALVO_BYTES) {
  const ids = []
  const obras = {}
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    if (!String(dados.nome || '').trim() || dados.desativado) continue
    let posicao = null
    const vistas = new Set()
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      const curta = chaveCurta(e?.chave)
      if (!curta || vistas.has(curta)) continue
      vistas.add(curta)
      if (posicao === null) { posicao = ids.length; ids.push(String(d.id)) }
      ;(obras[curta] ||= []).push(posicao)
    }
  }
  const textoIds = JSON.stringify(ids)
  const bytes = textoIds.length + JSON.stringify(obras).length
  const total = Math.max(1, Math.ceil(bytes / alvo))
  const partes = Array.from({ length: total }, () => ({}))
  for (const [curta, lista] of Object.entries(obras)) partes[parteDaObra(curta, total)][curta] = lista
  // indices/obrasDubladas: só as chaves curtas, para o selo "Dublado" e o filtro do Descobrir
  const chaves = Object.keys(obras).sort()
  return {
    principal: { versao: 1, atualizadoEm: agora, partes: total, ids: textoIds, obras: JSON.stringify(partes[0]) },
    extras: partes.slice(1).map((p) => ({ versao: 1, atualizadoEm: agora, obras: JSON.stringify(p) })),
    dubladas: { versao: 1, atualizadoEm: agora, total: chaves.length, obras: chaves.join(' ') },
    dubladores: ids.length,
    obras: Object.keys(obras).length,
    bytes,
  }
}

const lerJson = (texto, padrao) => {
  try { return JSON.parse(texto) ?? padrao } catch { return padrao }
}

/* documentos lidos (principal + partes) → { ids, obras } (estragado vira vazio) */
/* indices/obrasDubladas → Set das chaves curtas ("f603"); vazio se não existe ou é de outra versão */
export function lerObrasDubladas(doc) {
  if (!doc || doc.versao !== 1 || typeof doc.obras !== 'string') return new Set()
  return new Set(doc.obras.split(' ').filter(Boolean))
}
/* a chave da mídia ("filme:603"), mesmo quando ela só traz tipo e id */
export const chaveDaMidia = (m) => m?.chave || (m?.tipo && m?.id ? `${m.tipo}:${m.id}` : '')
/* o título tem voz cadastrada no app? */
export const temDublagem = (dubladas, midia) => Boolean(dubladas?.has(chaveCurta(chaveDaMidia(midia))))
/* a cópia local da dublagem das obras abertas (stores/dublagens.js): chave -> { atorId: { lista } } */
export const CHAVE_CACHE_DUBLAGENS = 'mustwatch:dublagens-cache'
/* as obras dessa cópia com alguma voz (formato novo { lista } e o antigo { id, nome }) */
export const obrasComVozNoCache = (cache) => Object.entries(cache && typeof cache === 'object' ? cache : {})
  .filter(([, atores]) => Object.values(atores && typeof atores === 'object' ? atores : {})
    .some((v) => (Array.isArray(v?.lista) ? v.lista.some((d) => d?.nome) : Boolean(v?.nome))))
  .map(([chave]) => chave)

/*
 * Para a marca do admin: o índice da rotina (semanal) mais o que este aparelho viu depois dele —
 * comVoz: obras com voz lidas/gravadas na sessão; semVoz: dublagem apagada na sessão (prevalece).
 */
export function temDublagemAgora(dubladas, midia, { comVoz, semVoz } = {}) {
  const curta = chaveCurta(chaveDaMidia(midia))
  if (!curta || semVoz?.has(curta)) return false
  return Boolean(comVoz?.has(curta) || dubladas?.has(curta))
}

export function lerVozes(principal, extras = []) {
  if (!principal || principal.versao !== 1) return { ids: [], obras: {} }
  const ids = lerJson(principal.ids, [])
  const obras = { ...lerJson(principal.obras, {}) }
  for (const p of extras) Object.assign(obras, lerJson(p?.obras, {}))
  return { ids: Array.isArray(ids) ? ids : [], obras }
}

/*
 * Só o que interessa a esta pessoa: dublador → chaves (longas) que ela assistiu. É isso que
 * fica guardado no aparelho (pequeno), em vez do índice inteiro.
 */
export function vozesDasChaves(indice, chaves) {
  const porDublador = {}
  for (const chave of chaves || []) {
    const curta = chaveCurta(chave)
    for (const posicao of indice?.obras?.[curta] || []) {
      const id = indice.ids[posicao]
      if (!id) continue
      ;(porDublador[id] ||= []).push(chave)
    }
  }
  return porDublador
}

/* o guardado ainda serve? (todas as chaves de agora já estavam na conta) */
export const vozesCobrem = (guardado, chaves) => Boolean(guardado?.chaves)
  && (chaves || []).every((c) => guardado.chaves.includes(c))

/*
 * Os dubladores que mais aparecem num conjunto de títulos (os do período):
 * [{ id, total, chaves }], do maior para o menor; empate: quem tem mais títulos no geral
 * (`totalGeral`, da Busca) e depois o id, para a ordem não mudar a cada abertura.
 */
export function topVozes(porDublador, chavesDoPeriodo, { limite = 5, minimo = 2, totalGeral = () => 0 } = {}) {
  const doPeriodo = new Set(chavesDoPeriodo || [])
  return Object.entries(porDublador || {})
    .map(([id, chaves]) => ({ id, chaves: [...new Set(chaves)].filter((c) => doPeriodo.has(c)) }))
    .map((v) => ({ ...v, total: v.chaves.length }))
    .filter((v) => v.total >= minimo)
    .sort((a, b) => b.total - a.total || totalGeral(b.id) - totalGeral(a.id) || a.id.localeCompare(b.id))
    .slice(0, limite)
}
