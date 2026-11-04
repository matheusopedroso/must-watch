/*
 * As páginas especiais (utils/especiais.js) no Firestore:
 *   especiais/{slug}  a página. Aberta a todos quando no ar (e, se agendada, chegada a hora); só o
 *                     admin grava (firestore.rules).
 *                     Ao abrir: 1 leitura, guardada no aparelho por 30 min (voltar à página não relê).
 *   indices/tema      os campos `especiais` ({ temaId: slug }), `destaque` (o da Início, com a seção) e
 *                     `agenda` (os agendados), trocados inteiros a cada mudança do admin.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'
import { estaNoAr } from '@/utils/especiais'

const VALIDADE_MS = 30 * 60 * 1000
const chaveLocal = (slug) => `mustwatch:especial-${slug}`
function lerLocal(slug) {
  try { return JSON.parse(localStorage.getItem(chaveLocal(slug)) || 'null') } catch { return null }
}
function guardar(slug, doc) {
  try {
    if (doc) localStorage.setItem(chaveLocal(slug), JSON.stringify({ lidoEm: Date.now(), doc }))
    else localStorage.removeItem(chaveLocal(slug))
  } catch { /* sem armazenamento */ }
}

/* a página (null = não existe ou não está no ar; o admin vê o rascunho e o agendado) */
export async function carregarEspecialFirebase(slug, { forcar = false } = {}) {
  if (!firebaseConfigurado || !slug) return null
  const local = forcar ? null : lerLocal(slug)
  if (local?.doc && Date.now() - Number(local.lidoEm || 0) < VALIDADE_MS) return local.doc
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  try {
    const snap = await getDoc(doc(contexto.db, 'especiais', String(slug)))
    const dados = snap.exists() ? snap.data() : null
    guardar(slug, estaNoAr(dados) ? dados : null) // o rascunho e o agendado (só o admin lê) não ficam no aparelho
    return dados
  } catch (e) {
    if (e?.code === 'permission-denied') return null // fora do ar, agendada (ou não existe): para quem não é admin, igual
    throw e
  }
}

/* admin: todas, a mais recente primeiro — 1 leitura por página */
export async function listarEspeciaisFirebase() {
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'especiais'))
  return snap.docs.map((d) => d.data()).sort((a, b) => Number(b.atualizadoEm || 0) - Number(a.atualizadoEm || 0))
}

/* admin: grava a página inteira (o slug é o id; trocar o endereço = gravar a nova e apagar a antiga) */
export async function salvarEspecialFirebase(especial) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o banco.')
  const { doc, setDoc } = contexto.firestore
  const dados = { ...especial, atualizadoEm: Date.now(), criadoEm: especial.criadoEm || Date.now() }
  await setDoc(doc(contexto.db, 'especiais', dados.slug), dados)
  guardar(dados.slug, null)
  return dados
}

export async function apagarEspecialFirebase(slug) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o banco.')
  const { doc, deleteDoc } = contexto.firestore
  await deleteDoc(doc(contexto.db, 'especiais', String(slug)))
  guardar(slug, null)
}

/*
 * admin: o que os especiais põem em indices/tema — o mapa tema → especial, o especial em destaque
 * na Início (com a seção dele) e os agendados — só esses três campos; o ajuste do tema fica como está
 */
export async function salvarIndiceDosEspeciaisFirebase({ especiais = {}, destaque = null, agenda = null } = {}) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o banco.')
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'indices', 'tema'), { especiais, destaque, agenda }, { mergeFields: ['especiais', 'destaque', 'agenda'] })
  return { especiais, destaque, agenda }
}

/* admin: quantos pediram o "Me avise quando abrir" de cada especial (functions/avisosEspeciais.js) → { [slug]: número } */
export async function contarPedidosDeAvisoFirebase(slugs = []) {
  if (!firebaseConfigurado || !slugs.length) return {}
  return (await chamarFuncaoFirebase('avisosEspeciaisPedidos', { slugs }))?.pedidos || {}
}
