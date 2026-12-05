/*
 * Ler um dado público pela borda (Cloudflare Worker → /dados/*, cloudflare/borda.js) antes do
 * Firestore (os índices abertos e, desde a etapa 2, os documentos das páginas abertas): a borda guarda a cópia 1 hora, então mil visitantes viram ~1 leitura do banco por hora
 * (e o visitante nem precisa baixar o SDK do Firestore para isso).
 *
 *   lerIndicePelaBorda(id) → { existe, dados } | null
 *   null = a borda não respondeu (fora do ar, limite do dia, desenvolvimento, admin): quem chama lê do
 *   Firestore, como antes. Nada depende da borda para funcionar.
 *
 * O admin lê sempre direto do banco (ignorarBorda, ligado em stores/conta.js): vê na hora o que gravou.
 * Plano: claude/plano-dados-publicos-na-borda.md. Testes: tests/dados-publicos.test.mjs.
 */
import { camposDoFirestore, caminhoDasPartesDoDublador, caminhoDoDocumento, caminhoDoEstudio, caminhoDoIndice, comPagina, documentoPublico, ehRespostaDaBorda, indicePublico, MAX_PAGINAS } from '@/utils/dadosPublicos'

const ESPERA = 4000 // ms: borda lenta = vai direto ao banco
let ignorar = false
let foraDoAr = false // falhou nesta sessão: não insiste a cada índice

export function ignorarBorda(sim = true) { ignorar = Boolean(sim) }

// no `npm run dev` não há Worker (o Vite devolveria o index.html): só no site publicado
const ligada = () => !ignorar && !foraDoAr && typeof fetch === 'function' && !import.meta.env?.DEV

export async function lerIndicePelaBorda(id, { buscar = (...a) => fetch(...a), ativa = ligada } = {}) {
  if (!indicePublico(id) || !ativa()) return null
  const controle = typeof AbortController === 'function' ? new AbortController() : null
  const relogio = controle ? setTimeout(() => controle.abort(), ESPERA) : null
  try {
    const r = await buscar(caminhoDoIndice(id), { signal: controle?.signal, headers: { accept: 'application/json' } })
    if (!r.ok || !String(r.headers.get('content-type') || '').includes('application/json')) throw new Error(`borda ${r.status}`)
    const corpo = await r.json()
    if (!ehRespostaDaBorda(corpo)) throw new Error('resposta que não é da borda')
    return { existe: corpo.existe, dados: corpo.dados }
  } catch {
    foraDoAr = true
    return null
  } finally {
    if (relogio) clearTimeout(relogio)
  }
}

/*
 * Etapa 2: um documento das páginas abertas (dublagens, dubladores, atoresDublados, pessoas) ou as
 * partes do resumo de um estúdio. A borda repassa a REST do Firestore como veio; a conversão é aqui.
 *   lerDocumentoPelaBorda(colecao, id) → { existe, dados } | null
 *   lerPartesDoEstudioPelaBorda(slug)  → [dados de cada parte] | null
 * null = a borda não respondeu: quem chama lê do Firestore, como antes.
 */
async function pedirABorda(caminho, buscar) {
  const controle = typeof AbortController === 'function' ? new AbortController() : null
  const relogio = controle ? setTimeout(() => controle.abort(), ESPERA) : null
  try {
    const r = await buscar(caminho, { signal: controle?.signal, headers: { accept: 'application/json' } })
    // sem o Worker, o Hosting devolve o index.html com 200: só vale com o carimbo da borda
    if (!r.ok || r.headers.get('x-borda') !== '1') throw new Error(`borda ${r.status}`)
    return { existe: r.headers.get('x-existe') !== '0', corpo: await r.json() }
  } catch {
    foraDoAr = true
    return null
  } finally {
    if (relogio) clearTimeout(relogio)
  }
}

export async function lerDocumentoPelaBorda(colecao, id, { buscar = (...a) => fetch(...a), ativa = ligada } = {}) {
  if (!documentoPublico(colecao, id) || !ativa()) return null
  const r = await pedirABorda(caminhoDoDocumento(colecao, id), buscar)
  if (!r) return null
  return r.existe && r.corpo?.fields ? { existe: true, dados: camposDoFirestore(r.corpo.fields) } : { existe: false, dados: null }
}

/*
 * uma lista (as partes de um estúdio ou de um dublador), seguindo as páginas: a REST corta por tamanho (a
 * Delart vem em 2). Uma página que falhar = null (quem chama lê do Firestore): nunca meia lista.
 */
async function lerListaPelaBorda(caminho, buscar) {
  const documentos = []
  let token = null
  for (let i = 0; i < MAX_PAGINAS; i++) {
    const r = await pedirABorda(comPagina(caminho, token), buscar)
    if (!r) return null
    documentos.push(...(r.corpo?.documents || []))
    token = r.corpo?.nextPageToken || null
    if (!token) return documentos.map((d) => camposDoFirestore(d.fields))
  }
  return null
}

export async function lerPartesDoEstudioPelaBorda(slug, { buscar = (...a) => fetch(...a), ativa = ligada } = {}) {
  if (!/^[a-z0-9-]{1,100}$/.test(String(slug || '')) || !ativa()) return null
  return lerListaPelaBorda(caminhoDoEstudio(slug), buscar)
}

/* as partes do índice de um dublador dividido (dubladores/{id}/partes) → [dados] | null */
export async function lerPartesDoDubladorPelaBorda(id, { buscar = (...a) => fetch(...a), ativa = ligada } = {}) {
  if (!documentoPublico('dubladores', id) || !ativa()) return null
  return lerListaPelaBorda(caminhoDasPartesDoDublador(id), buscar)
}

// só para os testes
export function _reiniciarBorda() { ignorar = false; foraDoAr = false }
