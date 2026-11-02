import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { notaDublagemValida } from '@/utils/notaDublagem'

/*
 * Firebase — avaliações públicas (avaliacoesPublicas/{obra}/itens/{uid}).
 */
const cacheAvaliacoesFirebase = new Map()
const TTL_AVALIACOES_PUBLICAS = 10 * 60 * 1000

export async function carregarAvaliacoesPublicas(chave, opcoes = {}) {
  if (!firebaseConfigurado || !chave) return []

  const chaveCache = String(chave)
  const agora = Date.now()
  const cached = cacheAvaliacoesFirebase.get(chaveCache)
  if (!opcoes.forcar && cached && agora - cached.quando < TTL_AVALIACOES_PUBLICAS) {
    return cached.itens.map((item) => ({ ...item }))
  }

  const contexto = await obterContextoFirestore()
  if (!contexto) return cached?.itens?.map((item) => ({ ...item })) || []

  const { collection, getDocs, limit, orderBy, query } = contexto.firestore
  const referencia = collection(contexto.db, 'avaliacoesPublicas', chaveCache, 'itens')
  const consulta = query(referencia, orderBy('atualizadoEm', 'desc'), limit(50))
  const snapshot = await getDocs(consulta)
  const itens = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
  cacheAvaliacoesFirebase.set(chaveCache, { quando: agora, itens })
  return itens.map((item) => ({ ...item }))
}

export function invalidarCacheAvaliacoesPublicas(chave) {
  if (!chave) return
  cacheAvaliacoesFirebase.delete(String(chave))
}

export async function salvarAvaliacaoPublicaFirebase(uid, chave, avaliacao, perfil = {}) {
  if (!firebaseConfigurado || !uid || !chave || !avaliacao) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc } = contexto.firestore
  const nota = Number(avaliacao.nota)
  if (!Number.isInteger(nota) || nota < 0 || nota > 10) return

  const tags = Array.isArray(avaliacao.tags)
    ? [...new Set(avaliacao.tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 20)
    : []
  const descricao = typeof avaliacao.descricao === 'string' ? avaliacao.descricao.trim().slice(0, 2000) : ''
  const spoiler = Boolean(avaliacao.spoiler)
  const oculto = Boolean(avaliacao.oculto)

  await setDoc(
    doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', uid),
    {
      userId: uid,
      chave: String(chave),
      nota,
      // a nota da dublagem (meia a 5 estrelas) ou null: "não vi dublado" (utils/notaDublagem.js)
      notaDublagem: notaDublagemValida(avaliacao.notaDublagem),
      tags,
      descricao,
      spoiler,
      oculto,
      nome: String(perfil.nome || 'Visitante').trim().slice(0, 120) || 'Visitante',
      foto: String(perfil.foto || '').trim().slice(0, 500),
      atualizadoEm: Date.now(),
    },
    { merge: true },
  )
  invalidarCacheAvaliacoesPublicas(chave)
}

export async function removerAvaliacaoPublicaFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { deleteDoc, doc } = contexto.firestore
  await deleteDoc(doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', uid))
  invalidarCacheAvaliacoesPublicas(chave)
}

export async function ocultarAvaliacaoPublicaFirebase(chave, userId, oculto = true) {
  if (!firebaseConfigurado || !chave || !userId) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, updateDoc } = contexto.firestore
  await updateDoc(
    doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', String(userId)),
    { oculto: Boolean(oculto) },
  )
  invalidarCacheAvaliacoesPublicas(chave)
  return true
}
