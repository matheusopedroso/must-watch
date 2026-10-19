/*
 * Firebase — Admin → Divulgação → Contatos (contatosDivulgacao/{id}): quem abordar e em que pé
 * está cada conversa. Só o admin lê e grava (firestore.rules). Custo: 1 consulta ao abrir a aba
 * (até 500 contatos) e 1 gravação por mudança. As regras dos campos: utils/contatosDivulgacao.js.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { idDoContato, lerContato, validarContato } from '@/utils/contatosDivulgacao'

const COLECAO = 'contatosDivulgacao'

async function contexto() {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  const ctx = await obterContextoFirestore()
  if (!ctx) throw new Error('Sem conexão com o servidor agora.')
  return ctx
}

export async function listarContatosFirebase() {
  const ctx = await contexto()
  const { collection, getDocs, limit, query } = ctx.firestore
  const snap = await getDocs(query(collection(ctx.db, COLECAO), limit(500)))
  return snap.docs.map((d) => lerContato(d.id, d.data()))
}

/* novo (sem id) ou edição dos dados do formulário (com id). Lança com a mensagem para a tela. */
export async function salvarContatoFirebase(entrada, id = null) {
  const { ok, erro, dados } = validarContato(entrada)
  if (!ok) throw new Error(erro)
  const ctx = await contexto()
  const { doc, setDoc, updateDoc } = ctx.firestore
  const agora = Date.now()
  if (id) {
    await updateDoc(doc(ctx.db, COLECAO, String(id)), { ...dados, atualizadoEm: agora })
    return { id: String(id), ...dados }
  }
  const novoId = idDoContato(dados.nome) || `contato-${agora}`
  const registro = { ...dados, status: 'abordar', contatoEm: null, notas: '', criadoEm: agora, atualizadoEm: agora }
  await setDoc(doc(ctx.db, COLECAO, novoId), registro)
  return lerContato(novoId, registro)
}

/* etapa, data do contato ou anotações (o que a lista muda sem abrir o formulário) */
export async function atualizarContatoFirebase(id, campos) {
  const ctx = await contexto()
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, COLECAO, String(id)), { ...campos, atualizadoEm: Date.now() })
}

export async function apagarContatoFirebase(id) {
  const ctx = await contexto()
  const { deleteDoc, doc } = ctx.firestore
  await deleteDoc(doc(ctx.db, COLECAO, String(id)))
}

/* as sugestões iniciais (src/dados/contatosIniciais.js), sem repetir quem já existe: 1 gravação em lote */
export async function importarContatosFirebase(lista = [], idsExistentes = []) {
  const ctx = await contexto()
  const { doc, writeBatch } = ctx.firestore
  const ja = new Set(idsExistentes)
  const agora = Date.now()
  const novos = []
  for (const entrada of lista) {
    const { ok, dados } = validarContato(entrada)
    const id = ok && idDoContato(dados.nome)
    if (!id || ja.has(id)) continue
    ja.add(id)
    novos.push(lerContato(id, { ...dados, status: 'abordar', contatoEm: null, notas: '', criadoEm: agora }))
  }
  if (!novos.length) return []
  const lote = writeBatch(ctx.db)
  for (const c of novos) {
    const { id, ...resto } = c
    lote.set(doc(ctx.db, COLECAO, id), { ...resto, atualizadoEm: agora })
  }
  await lote.commit()
  return novos
}

/* liga vários contatos às páginas do app de uma vez (pares: [{ id, pessoaId }]): 1 gravação em lote */
export async function ligarPaginasFirebase(pares = []) {
  if (!pares.length) return
  const ctx = await contexto()
  const { doc, writeBatch } = ctx.firestore
  const lote = writeBatch(ctx.db)
  const agora = Date.now()
  for (const { id, pessoaId } of pares) lote.update(doc(ctx.db, COLECAO, String(id)), { pessoaId: String(pessoaId), atualizadoEm: agora })
  await lote.commit()
}

/* quantas vezes cada convite dos contatos já foi usado → { codigo: usos } (consultas de até 30) */
export async function usosDosConvitesFirebase(codigos = []) {
  const unicos = [...new Set(codigos.filter(Boolean))]
  if (!unicos.length) return {}
  const ctx = await contexto()
  const { collection, documentId, getDocs, limit, query, where } = ctx.firestore
  const usos = {}
  for (let i = 0; i < unicos.length; i += 30) {
    const bloco = unicos.slice(i, i + 30)
    const snap = await getDocs(query(collection(ctx.db, 'convites'), where(documentId(), 'in', bloco), limit(bloco.length)))
    snap.forEach((d) => { usos[d.id] = Number(d.data()?.usos || 0) })
  }
  return usos
}
