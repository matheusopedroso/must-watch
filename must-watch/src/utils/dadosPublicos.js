/*
 * Os dados públicos servidos pela borda (Cloudflare Worker, cloudflare/borda.js → /dados/*), em vez
 * de cada visitante ler o Firestore. Usado pelos dois lados: o Worker (o que pode pedir, como
 * converter) e o app (services/borda.js, o endereço). Sem imports com "@": o Worker também empacota.
 *
 * A borda só LÊ o mesmo documento que o app já lê sem conta (firestore.rules → indices/{id}: a lista
 * aberta) e guarda uma cópia por 1 hora. As gravações continuam no Firestore, do mesmo jeito.
 * Plano: claude/plano-dados-publicos-na-borda.md (no projeto). Testes: tests/dados-publicos.test.mjs.
 */

export const PROJETO_FIRESTORE = 'filmtoday-1276'
// a chave pública do app (a mesma do firebaseConfig): a REST respeita as regras como um visitante
export const CHAVE_PUBLICA = 'AIzaSyDIOYrmUITuXHF3nKA_u9h6EnCvqee1w2w'

// os índices que firestore.rules abre para todos (mudou lá, muda aqui)
const INDICES_ABERTOS = new Set(['planos', 'obrasDubladas', 'redublagens', 'pessoasDesativadas', 'legendas', 'tema', 'estudios'])
const INDICES_EM_PARTES = /^(creditosFicha|dubladoresBusca)(-[0-9]{1,2})?$/

export const indicePublico = (id) => INDICES_ABERTOS.has(String(id)) || INDICES_EM_PARTES.test(String(id))

// quanto tempo a borda guarda (segundos): o documento e a resposta "não existe"
export const VALIDADE_INDICE = 3600
export const VALIDADE_AUSENTE = 600
// no navegador, só um pouco (o app já guarda os índices no aparelho: utils/cacheDiario.js)
export const VALIDADE_NAVEGADOR = 300

export const caminhoDoIndice = (id) => `/dados/indices/${encodeURIComponent(id)}`

/* /dados/indices/{id} → o id (ou null, se não for um índice aberto) */
export function indiceDoCaminho(caminho) {
  const m = /^\/dados\/indices\/([A-Za-z0-9-]{1,60})$/.exec(String(caminho || ''))
  return m && indicePublico(m[1]) ? m[1] : null
}

/*
 * Etapa 2 (26/11/2026): os documentos das páginas abertas — a dublagem de cada obra, o índice de cada
 * dublador, o de cada ator original, o complemento de cada pessoa e o resumo de cada estúdio. As
 * regras abrem todos para leitura (get: if true / partes: read: if true) e só o admin grava — e o
 * admin lê sempre direto do banco. A borda passa a resposta da REST como veio (sem converter: o
 * índice de um dublador grande tem centenas de KB e o Worker grátis tem 10 ms de CPU); quem converte é
 * o app (camposDoFirestore). Validade: 6 horas (o visitante vê a edição do admin em até 6 h; o admin vê na
 * hora). Era 1 h até 14/12/2026: os robôs varriam milhares de páginas e cada cópia vencida voltava a ler o banco
 * (~24 mil leituras por dia, a metade da cota grátis).
 */
const ID_DE_PESSOA = /^(\d{1,10}|mw-[a-z0-9-]{1,100})$/
export const DOCUMENTOS_DA_BORDA = {
  dublagens: /^(filme|serie):\d{1,10}$/,
  dubladores: ID_DE_PESSOA,
  atoresDublados: ID_DE_PESSOA,
  pessoas: ID_DE_PESSOA,
}
export const VALIDADE_DOCUMENTO = 6 * 3600
export const documentoPublico = (colecao, id) => Boolean(DOCUMENTOS_DA_BORDA[colecao]?.test(String(id ?? '')))
export const caminhoDoDocumento = (colecao, id) => `/dados/doc/${colecao}/${encodeURIComponent(String(id))}`
/* /dados/doc/{colecao}/{id} → { colecao, id } (ou null) */
export function documentoDoCaminho(caminho) {
  const m = /^\/dados\/doc\/([A-Za-z]{1,30})\/([^/]{1,140})$/.exec(String(caminho || ''))
  if (!m) return null
  let id
  try { id = decodeURIComponent(m[2]) } catch { return null }
  return documentoPublico(m[1], id) ? { colecao: m[1], id } : null
}
// o resumo da página do estúdio: estudiosObras/{slug}/partes (functions/vinculos.js → resumosCompletos)
const SLUG_DE_ESTUDIO = /^[a-z0-9-]{1,100}$/
export const caminhoDoEstudio = (slug) => `/dados/estudio/${slug}`

/*
 * As listas (as partes de um estúdio, as de um dublador) vêm em páginas: a REST do Firestore corta a resposta
 * por tamanho (a Delart, ~11 MB, vem em 2 páginas: 4 + 3 partes) e manda nextPageToken. A borda aceita
 * ?pagina=<token> e guarda cada página; quem lê segue as páginas até o fim (MAX_PAGINAS).
 */
export const MAX_PAGINAS = 30
export const TOKEN_DE_PAGINA = /^[A-Za-z0-9_\-+/=.~]{1,1000}$/
export const comPagina = (caminho, token) => (token ? `${caminho}?pagina=${encodeURIComponent(token)}` : caminho)
export function estudioDoCaminho(caminho) {
  const m = /^\/dados\/estudio\/([^/]{1,100})$/.exec(String(caminho || ''))
  return m && SLUG_DE_ESTUDIO.test(m[1]) ? m[1] : null
}
export const enderecoDasPartes = (slug) =>
  `https://firestore.googleapis.com/v1/projects/${PROJETO_FIRESTORE}/databases/(default)/documents/estudiosObras/${slug}/partes?pageSize=300&key=${CHAVE_PUBLICA}`

// as partes do índice de um dublador dividido (dubladores/{id}/partes, utils/indiceCompacto.js → partesDoIndice)
export const caminhoDasPartesDoDublador = (id) => `/dados/partes/dubladores/${encodeURIComponent(String(id))}`
export function dubladorDasPartes(caminho) {
  const m = /^\/dados\/partes\/dubladores\/([^/]{1,140})$/.exec(String(caminho || ''))
  if (!m) return null
  let id
  try { id = decodeURIComponent(m[1]) } catch { return null }
  return documentoPublico('dubladores', id) ? id : null
}
export const enderecoDasPartesDoDublador = (id) =>
  `https://firestore.googleapis.com/v1/projects/${PROJETO_FIRESTORE}/databases/(default)/documents/dubladores/${encodeURIComponent(String(id))}/partes?pageSize=60&key=${CHAVE_PUBLICA}`

export const enderecoFirestore = (colecao, id) =>
  `https://firestore.googleapis.com/v1/projects/${PROJETO_FIRESTORE}/databases/(default)/documents/${colecao}/${encodeURIComponent(id)}?key=${CHAVE_PUBLICA}`

/*
 * Um valor da REST do Firestore ({ stringValue: "…" }, { mapValue: { fields } }…) → o mesmo dado que o
 * SDK entrega em snap.data(). Data (timestampValue) vira milissegundos: os índices abertos não têm
 * nenhuma hoje (o app grava Date.now()), e um número é o que o app espera nesses campos.
 */
export function valorDoFirestore(valor) {
  if (!valor || typeof valor !== 'object') return null
  if ('stringValue' in valor) return valor.stringValue
  if ('integerValue' in valor) return Number(valor.integerValue)
  if ('doubleValue' in valor) return Number(valor.doubleValue)
  if ('booleanValue' in valor) return valor.booleanValue
  if ('nullValue' in valor) return null
  if ('mapValue' in valor) return camposDoFirestore(valor.mapValue?.fields)
  if ('arrayValue' in valor) return (valor.arrayValue?.values || []).map(valorDoFirestore)
  if ('timestampValue' in valor) return Date.parse(valor.timestampValue)
  if ('referenceValue' in valor) return valor.referenceValue
  if ('geoPointValue' in valor) return { ...valor.geoPointValue }
  if ('bytesValue' in valor) return valor.bytesValue
  return null
}

export function camposDoFirestore(campos = {}) {
  const saida = {}
  for (const [nome, valor] of Object.entries(campos || {})) saida[nome] = valorDoFirestore(valor)
  return saida
}

/*
 * A resposta da borda: { borda: 1, existe, dados } — "borda" marca que veio mesmo do Worker (sem
 * ele, o Firebase Hosting devolve o index.html com 200 para qualquer caminho).
 */
export const respostaDaBorda = (dados) => ({ borda: 1, existe: dados != null, dados: dados ?? null })
export const ehRespostaDaBorda = (corpo) => corpo?.borda === 1 && typeof corpo.existe === 'boolean'
