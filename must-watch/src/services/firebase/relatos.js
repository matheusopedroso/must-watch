/*
 * Firebase — relatos do beta (relatos/{id}): "Reportar um problema" no menu do perfil.
 *   { tipo: 'problema' | 'dublagem' | 'ideia', status: 'aberto' | 'resolvido' | 'arquivado', texto,
 *     contexto: { rota, tela, versao, aparelho }, autor: { uid, nome, email }, criadoEm, resolvidoEm? }
 * Regras: quem tem acesso ao beta cria (sempre aberto, com limites); só o admin lê e resolve.
 * Regras do texto e do contexto em utils/relatos.js.
 */
import { firebaseConfigurado, garantirUsuarioFirebase, obterContextoFirestore } from './base.js'
import { MAX_TEXTO_RELATO, TIPOS_RELATO } from '@/utils/relatos'

const texto = (v, max) => String(v || '').trim().slice(0, max)
const TIPOS = TIPOS_RELATO.map((t) => t.id)

export async function criarRelatoFirebase({ tipo, texto: conteudo, contexto = {} }) {
  if (!firebaseConfigurado || !TIPOS.includes(tipo) || !texto(conteudo, MAX_TEXTO_RELATO)) return null
  await garantirUsuarioFirebase()
  const ctx = await obterContextoFirestore()
  const usuario = ctx?.auth?.currentUser
  if (!ctx || !usuario) return null
  const { collection, addDoc } = ctx.firestore
  const registro = {
    tipo,
    status: 'aberto',
    texto: texto(conteudo, MAX_TEXTO_RELATO),
    contexto: {
      rota: texto(contexto.rota, 300), tela: texto(contexto.tela, 150),
      versao: texto(contexto.versao, 60), aparelho: texto(contexto.aparelho, 200),
    },
    autor: {
      uid: usuario.uid,
      nome: texto(usuario.displayName || usuario.providerData?.[0]?.displayName, 120),
      email: texto(usuario.email || usuario.providerData?.[0]?.email, 200),
    },
    criadoEm: Date.now(),
  }
  const ref = await addDoc(collection(ctx.db, 'relatos'), registro)
  return { id: ref.id, ...registro }
}

/*
 * "Mandar este caso" (prévia da importação): um relato do tipo "importacao" com o texto da página
 * e as linhas sem ator (utils/casoImportacao.js). Vai para os Relatos do admin.
 */
export async function enviarCasoImportacaoFirebase({ texto: resumo, caso, contexto = {} }) {
  if (!firebaseConfigurado || !caso) return null
  await garantirUsuarioFirebase()
  const ctx = await obterContextoFirestore()
  const usuario = ctx?.auth?.currentUser
  if (!ctx || !usuario) return null
  const { collection, addDoc } = ctx.firestore
  const registro = {
    tipo: 'importacao',
    status: 'aberto',
    texto: texto(resumo, MAX_TEXTO_RELATO) || 'Caso de importação',
    contexto: { rota: texto(contexto.rota, 300), tela: texto(contexto.tela, 150), versao: texto(contexto.versao, 60), aparelho: texto(contexto.aparelho, 200) },
    autor: {
      uid: usuario.uid,
      nome: texto(usuario.displayName || usuario.providerData?.[0]?.displayName, 120),
      email: texto(usuario.email || usuario.providerData?.[0]?.email, 200),
    },
    caso,
    criadoEm: Date.now(),
  }
  const ref = await addDoc(collection(ctx.db, 'relatos'), registro)
  return { id: ref.id, ...registro }
}

// Admin: os abertos (até 300), mais novos primeiro. Ordena no cliente (sem índice composto).
export async function listarRelatosFirebase() {
  if (!firebaseConfigurado) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where, limit } = ctx.firestore
  const snap = await getDocs(query(collection(ctx.db, 'relatos'), where('status', '==', 'aberto'), limit(300)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))
}

// Admin: quantos abertos (agregação barata, para o número da aba)
export async function contarRelatosFirebase() {
  if (!firebaseConfigurado) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { collection, getCount, query, where } = ctx.firestore
  try {
    return (await getCount(query(collection(ctx.db, 'relatos'), where('status', '==', 'aberto')))).data().count
  } catch {
    return null
  }
}

export async function resolverRelatoFirebase(id, status) {
  if (!firebaseConfigurado || !id || !['resolvido', 'arquivado'].includes(status)) return false
  const ctx = await obterContextoFirestore()
  if (!ctx) return false
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, 'relatos', String(id)), { status, resolvidoEm: Date.now() })
  return true
}
