import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { modoTesteAtivo, apagarCopia } from '@/services/modoTeste'
import { ordenarPopulares, resumoParaSalvas } from '@/utils/listasPublicas'

/*
 * Listas públicas (a cópia é gravada junto com a lista privada: services/firebase/usuario.js).
 * Leituras:
 *   listasPublicas/{id}                           1 por lista aberta pelo link (5 min em memória)
 *   usuarios/{uid}/configuracoes/listasSalvas     1 para a aba Salvas inteira (resumos de cada uma)
 *   listasPublicas (20 mais salvas)               20 para a aba Populares (30 min no aparelho)
 * Salvar/tirar: 1 lote = resumo nas Salvas + `salvos` ±1 na cópia pública.
 */

const VALIDADE_LISTA_MS = 5 * 60 * 1000
const VALIDADE_POPULARES_MS = 30 * 60 * 1000
const CHAVE_POPULARES = 'mustwatch:listas-populares'
const POPULARES = 20
const listasEmMemoria = new Map() // id -> { lidoEm, dados }
const salvasEmMemoria = new Map() // uid -> { [id]: resumo }

/* uma lista pública (null se não existe mais / nunca foi pública) */
export async function carregarListaPublicaFirebase(id, { forcar = false } = {}) {
  if (!firebaseConfigurado || !id) return null
  const guardada = listasEmMemoria.get(id)
  if (!forcar && guardada && Date.now() - guardada.lidoEm < VALIDADE_LISTA_MS) return guardada.dados
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  if (forcar && modoTesteAtivo()) await apagarCopia(`doc:listasPublicas/${id}`)
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'listasPublicas', id))
  const dados = snap.exists() ? { id, ...snap.data() } : null
  listasEmMemoria.set(id, { lidoEm: Date.now(), dados })
  return dados
}

/* aba Salvas: { [id]: { nome, dono, capa, capas, total, salvoEm } } — 1 leitura */
export async function carregarListasSalvasFirebase(uid) {
  if (!firebaseConfigurado || !uid) return {}
  if (salvasEmMemoria.has(uid)) return salvasEmMemoria.get(uid)
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'listasSalvas'))
  const listas = (snap.exists() && snap.data()?.listas) || {}
  salvasEmMemoria.set(uid, listas)
  return listas
}

/*
 * Salva (ou tira das salvas) uma lista pública de outra pessoa.
 * pub: a lista pública (precisa de id, nome, dono, capas, total). existe = a cópia ainda está no banco
 * (tirar uma lista que o dono já apagou só limpa as Salvas, sem mexer no contador).
 */
export async function definirListaSalvaFirebase(uid, pub, salvar, { existe = true } = {}) {
  if (!firebaseConfigurado || !uid || !pub?.id) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, writeBatch, increment, deleteField } = contexto.firestore
  const refSalvas = doc(contexto.db, 'usuarios', uid, 'configuracoes', 'listasSalvas')
  const lote = writeBatch(contexto.db)
  const resumo = resumoParaSalvas(pub)
  if (salvar) lote.set(refSalvas, { listas: { [pub.id]: resumo } }, { merge: true })
  else lote.set(refSalvas, { listas: { [pub.id]: deleteField() } }, { merge: true })
  if (existe) lote.update(doc(contexto.db, 'listasPublicas', pub.id), { salvos: increment(salvar ? 1 : -1) })
  await lote.commit()

  // atualiza o que está em memória sem reler
  const atuais = { ...(salvasEmMemoria.get(uid) || {}) }
  if (salvar) atuais[pub.id] = resumo
  else delete atuais[pub.id]
  salvasEmMemoria.set(uid, atuais)
  const lida = listasEmMemoria.get(pub.id)
  if (lida?.dados) lida.dados = { ...lida.dados, salvos: Math.max(0, (Number(lida.dados.salvos) || 0) + (salvar ? 1 : -1)) }
  return true
}

/* aba Populares: as mais salvas (guardadas 30 min no aparelho) */
export async function carregarListasPopularesFirebase({ forcar = false } = {}) {
  if (!firebaseConfigurado) return []
  if (!forcar) {
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_POPULARES) || 'null')
      if (salvo && Date.now() - salvo.lidoEm < VALIDADE_POPULARES_MS) return salvo.listas
    } catch { /* sem cópia */ }
  }
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs, limit, orderBy, query } = contexto.firestore
  const snap = await getDocs(query(collection(contexto.db, 'listasPublicas'), orderBy('salvos', 'desc'), limit(POPULARES)))
  // para a aba só o resumo (os títulos vêm ao abrir a lista)
  const listas = ordenarPopulares(snap.docs.map((d) => {
    const x = d.data() || {}
    return { id: d.id, uid: x.uid, nome: x.nome, dono: x.dono, capa: x.capa || null, capas: x.capas || [], total: x.total, salvos: x.salvos, atualizadoEm: x.atualizadoEm }
  }))
  try { localStorage.setItem(CHAVE_POPULARES, JSON.stringify({ lidoEm: Date.now(), listas })) } catch { /* sem espaço */ }
  return listas
}

// ao sair da conta: esquece as salvas em memória
export const esquecerListasSalvas = () => salvasEmMemoria.clear()
