/*
 * Ler um dado público pela borda (Cloudflare Worker → /dados/*, cloudflare/borda.js) antes do
 * Firestore: a borda guarda a cópia 1 hora, então mil visitantes viram ~1 leitura do banco por hora
 * (e o visitante nem precisa baixar o SDK do Firestore para isso).
 *
 *   lerIndicePelaBorda(id) → { existe, dados } | null
 *   null = a borda não respondeu (fora do ar, limite do dia, desenvolvimento, admin): quem chama lê do
 *   Firestore, como antes. Nada depende da borda para funcionar.
 *
 * O admin lê sempre direto do banco (ignorarBorda, ligado em stores/conta.js): vê na hora o que gravou.
 * Plano: claude/plano-dados-publicos-na-borda.md. Testes: tests/dados-publicos.test.mjs.
 */
import { caminhoDoIndice, ehRespostaDaBorda, indicePublico } from '@/utils/dadosPublicos'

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

// só para os testes
export function _reiniciarBorda() { ignorar = false; foraDoAr = false }
