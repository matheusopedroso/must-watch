/*
 * Perfil de editor (functions/editores.js).
 *
 * Editor: grava pela função salvarDublagemEditor (manda o que quer em cada ator; o servidor monta
 * as gravações como as do admin) e pede exclusões pela pedirExclusaoEditor. Nada vai direto ao banco.
 * Admin: liga/desliga editores (definirEditor), lê o histórico (edicoes) e os pedidos
 * (pedidosExclusao) e marca o que desfez/aprovou/recusou.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'
import { normalizarFicha } from '@/utils/fichaDublagem'

/*
 * Editor: grava a dublagem da obra. Manda só o que ele quer em cada ator (e a ficha/fonte); o
 * servidor lê a obra no banco e monta os índices com a mesma regra do app.
 * → { ok, restantes } ou lança o erro do servidor (erro.motivo: 'exclusao' | 'conferida' | 'limite' | 'invalido').
 * O editor não marca a obra como conferida nem mexe na importação automática.
 */
export async function salvarComoEditorFirebase(chave, entradas = [], extras = {}) {
  return enviar({
    chave: String(chave),
    entradas: entradas.map((e) => ({
      ator: { id: e.ator?.id, nome: e.ator?.nome || '', personagem: e.ator?.personagem || null },
      lista: (e.lista || []).filter((d) => d?.nome),
    })),
    ...(extras.ficha ? { ficha: extras.ficha } : {}),
    ...(extras.fonte?.url ? { fonte: extras.fonte } : {}),
  })
}

/* Editor: a ficha da obra (só acrescenta ou edita versões: tirar vira pedido) */
export async function salvarFichaComoEditorFirebase(chave, ficha) {
  const limpa = normalizarFicha(ficha)
  await enviar({ chave: String(chave), entradas: [], ficha: limpa })
  return limpa
}

async function enviar(dados) {
  try {
    return await chamarFuncaoFirebase('salvarDublagemEditor', dados)
  } catch (erro) {
    erro.motivo = erro.details?.motivo || 'invalido'
    throw erro
  }
}

/* Editor: pedido para o admin. tipo 'ator' { ator, antes, depois } | 'ficha' { antes, depois } | 'obra' */
export const pedirExclusaoFirebase = (pedido) => chamarFuncaoFirebase('pedirExclusaoEditor', pedido)

/* ─── admin ─── */

export const definirEditorFirebase = (uid, { ativo, limiteDia }) => chamarFuncaoFirebase('definirEditor', { uid, ativo, limiteDia })

async function contexto() {
  if (!firebaseConfigurado) return null
  return obterContextoFirestore()
}

/* as últimas edições (todas as pessoas), as mais novas primeiro */
export async function carregarEdicoesFirebase(limite = 60) {
  const c = await contexto()
  if (!c) return []
  const { collection, query, orderBy, limit, getDocs } = c.firestore
  const snap = await getDocs(query(collection(c.db, 'edicoes'), orderBy('em', 'desc'), limit(limite)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function marcarEdicaoDesfeitaFirebase(id) {
  const c = await contexto()
  if (!c) return
  const { doc, updateDoc } = c.firestore
  await updateDoc(doc(c.db, 'edicoes', id), { desfeita: true, desfeitaEm: Date.now() })
}

/* os pedidos esperando resposta, os mais antigos primeiro */
export async function carregarPedidosExclusaoFirebase() {
  const c = await contexto()
  if (!c) return []
  const { collection, query, where, getDocs } = c.firestore
  const snap = await getDocs(query(collection(c.db, 'pedidosExclusao'), where('status', '==', 'pendente')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))
}

/* quantos pedidos esperam (o número da aba Editores) */
export async function contarPedidosExclusaoFirebase() {
  const c = await contexto()
  if (!c) return null
  const { collection, getCount, query, where } = c.firestore
  try {
    return (await getCount(query(collection(c.db, 'pedidosExclusao'), where('status', '==', 'pendente')))).data().count
  } catch {
    return null
  }
}

export async function responderPedidoFirebase(id, status) {
  const c = await contexto()
  if (!c) return
  const { doc, updateDoc } = c.firestore
  await updateDoc(doc(c.db, 'pedidosExclusao', id), { status, respondidoEm: Date.now() })
}
