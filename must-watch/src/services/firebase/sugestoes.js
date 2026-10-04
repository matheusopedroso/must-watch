/*
 * Firebase — sugestões de dublagem enviadas pelos usuários (sugestoes/{id}).
 *   { tipo: 'dublador' | 'estudio', status: 'pendente' | 'aceita' | 'recusada',
 *     midia: { chave, id, tipo, titulo, poster, ano },
 *     ator: { id, nome, foto, personagem },
 *     dublador: { id, local, nome, foto },   // quem dubla (novo, ou o já cadastrado no caso de estúdio)
 *     estudio, observacao, autor: { uid, nome }, criadoEm, resolvidoEm? }
 * Regras: quem tem acesso cria (só as próprias, sempre pendente); só o admin lê todas e resolve.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'

const texto = (v, max) => String(v || '').trim().slice(0, max)
const numero = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

export async function criarSugestaoFirebase({ tipo, midia, ator, dublador, estudio = '', observacao = '' }) {
  if (!firebaseConfigurado || !['dublador', 'estudio'].includes(tipo) || !midia?.chave || !ator?.id || !dublador?.nome) return null
  const contexto = await obterContextoFirestore()
  const usuario = contexto?.auth?.currentUser
  if (!contexto || !usuario) return null
  const { collection, addDoc } = contexto.firestore
  const registro = {
    tipo,
    status: 'pendente',
    midia: {
      chave: texto(midia.chave, 60), id: numero(midia.id), tipo: midia.tipo === 'serie' ? 'serie' : 'filme',
      titulo: texto(midia.titulo, 200), poster: texto(midia.poster, 300), ano: texto(midia.ano, 4),
    },
    ator: { id: numero(ator.id), nome: texto(ator.nome, 120), foto: texto(ator.foto, 300), personagem: texto(ator.personagem, 200) },
    dublador: { id: numero(dublador.id), local: texto(dublador.local, 80), nome: texto(dublador.nome, 120), foto: texto(dublador.foto, 300) },
    estudio: texto(estudio, 120),
    observacao: texto(observacao, 500),
    autor: { uid: usuario.uid, nome: texto(usuario.displayName || usuario.providerData?.[0]?.displayName, 120) },
    criadoEm: Date.now(),
  }
  const ref = await addDoc(collection(contexto.db, 'sugestoes'), registro)
  return { id: ref.id, ...registro }
}

// Admin: pendentes (até 300). Ordena no cliente para não exigir índice composto.
export async function listarSugestoesPendentesFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs, query, where, limit } = contexto.firestore
  const snap = await getDocs(query(collection(contexto.db, 'sugestoes'), where('status', '==', 'pendente'), limit(300)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))
}

// Admin: só a contagem das pendentes (agregação barata, para o número da aba)
export async function contarSugestoesPendentesFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getCount, query, where } = contexto.firestore
  if (typeof getCount !== 'function') return null
  try {
    return (await getCount(query(collection(contexto.db, 'sugestoes'), where('status', '==', 'pendente')))).data().count
  } catch {
    return null
  }
}

// Sugestões do próprio usuário (a regra só deixa ler as suas), mais recentes primeiro
export async function listarMinhasSugestoesFirebase(max = 50) {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  const uid = contexto?.auth?.currentUser?.uid
  if (!contexto || !uid) return []
  const { collection, getDocs, query, where, limit } = contexto.firestore
  const snap = await getDocs(query(collection(contexto.db, 'sugestoes'), where('autor.uid', '==', uid), limit(max)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))
}

export async function resolverSugestaoFirebase(id, status) {
  if (!firebaseConfigurado || !id || !['aceita', 'recusada'].includes(status)) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc } = contexto.firestore
  await updateDoc(doc(contexto.db, 'sugestoes', String(id)), { status, resolvidoEm: Date.now() })
  return true
}
