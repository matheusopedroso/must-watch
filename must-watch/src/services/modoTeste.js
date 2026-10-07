/*
 * Modo de teste (admin, por aparelho): para testar telas sem gastar a cota do Firebase.
 * Ligado, o app guarda neste navegador (IndexedDB) tudo o que lê:
 *   - Firestore: cada documento/consulta é lido uma vez e depois vem do aparelho
 *     (as gravações continuam indo para o banco e atualizam a cópia local)
 *   - TMDB: as respostas ficam congeladas, então as listas e os títulos não mudam
 * Desligar (ou "Limpar cópia") apaga tudo e o app volta a ler do banco.
 * O estado é lido uma vez ao abrir o app: ligar/desligar recarrega a página.
 */
const CHAVE = 'mustwatch:modo-teste'
const BANCO = 'mustwatch-modo-teste'
const LOJA = 'itens'

function lerLigado() {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(CHAVE) === '1' } catch { return false }
}
const ligado = lerLigado()
export const modoTesteAtivo = () => ligado

// leituras evitadas nesta sessão (mostradas no painel do admin)
export const economia = { firestore: 0, tmdb: 0 }

/* ---------- armazenamento: memória + IndexedDB (sem IndexedDB, só memória) ---------- */
const memoria = new Map()
let bancoPromessa = null

function abrirBanco() {
  if (bancoPromessa) return bancoPromessa
  bancoPromessa = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const pedido = indexedDB.open(BANCO, 1)
      pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA)
      pedido.onsuccess = () => resolve(pedido.result)
      pedido.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return bancoPromessa
}

async function operar(modo, fn) {
  const banco = await abrirBanco()
  if (!banco) return undefined
  return new Promise((resolve) => {
    try {
      const transacao = banco.transaction(LOJA, modo)
      const pedido = fn(transacao.objectStore(LOJA))
      transacao.oncomplete = () => resolve(pedido?.result)
      transacao.onerror = () => resolve(undefined)
      transacao.onabort = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

export async function lerCopia(chave) {
  if (memoria.has(chave)) return memoria.get(chave)
  const valor = await operar('readonly', (loja) => loja.get(chave))
  if (valor !== undefined) memoria.set(chave, valor)
  return valor
}

export async function guardarCopia(chave, valor) {
  memoria.set(chave, valor)
  await operar('readwrite', (loja) => loja.put(valor, chave))
}

export async function apagarCopia(chave) {
  memoria.delete(chave)
  await operar('readwrite', (loja) => loja.delete(chave))
}

// apaga as cópias cujas chaves passam no filtro (ex.: consultas de uma coleção)
export async function apagarCopiasSe(filtro) {
  for (const chave of [...memoria.keys()]) if (filtro(chave)) memoria.delete(chave)
  const chaves = (await operar('readonly', (loja) => loja.getAllKeys())) || []
  const alvo = chaves.filter((c) => filtro(String(c)))
  if (alvo.length) await operar('readwrite', (loja) => { alvo.forEach((c) => loja.delete(c)) })
}

export async function contarCopias() {
  const total = await operar('readonly', (loja) => loja.count())
  return Number(total) || memoria.size
}

export async function limparCopias() {
  memoria.clear()
  await operar('readwrite', (loja) => loja.clear())
}

// liga/desliga e recarrega (o estado é lido uma vez, ao abrir o app)
export async function definirModoTeste(ativo) {
  try {
    if (ativo) localStorage.setItem(CHAVE, '1')
    else localStorage.removeItem(CHAVE)
  } catch {
    /* sem localStorage: não há como ligar */
  }
  if (!ativo) await limparCopias()
  if (typeof window !== 'undefined') window.location.reload()
}
