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
const INDICES_ABERTOS = new Set(['planos', 'obrasDubladas', 'redublagens', 'pessoasDesativadas', 'legendas', 'tema'])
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
