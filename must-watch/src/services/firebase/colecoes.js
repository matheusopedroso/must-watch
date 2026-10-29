import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { modoTesteAtivo, apagarCopia } from '@/services/modoTeste'
import { ID_CATALOGO } from '@/utils/colecoes'

/*
 * As coleções do Must Watch (utils/colecoes.js), dois tipos de documento em `colecoes/`:
 *   colecoes/catalogo  o índice leve: { itens: { [slug]: entrada } }. 1 leitura, guardada no
 *                      aparelho por 6 horas (a faixa da Início, o admin e a página do título usam
 *                      a mesma cópia).
 *   colecoes/{slug}    a coleção inteira, lida ao abrir a página dela (guardada no aparelho por 6
 *                      horas também: voltar à página não relê).
 * Leitura aberta a todos (as páginas são públicas); só o admin grava (firestore.rules).
 */
const VALIDADE_MS = 6 * 60 * 60 * 1000
const memoria = {} // id -> { lidoEm, doc }
const emVoo = {}

const chaveLocal = (id) => `mustwatch:colecao-${id}`
function lerLocal(id) {
  try { return JSON.parse(localStorage.getItem(chaveLocal(id)) || 'null') } catch { return null }
}
function guardar(id, doc) {
  memoria[id] = { lidoEm: Date.now(), doc }
  try { localStorage.setItem(chaveLocal(id), JSON.stringify(memoria[id])) } catch { /* sem espaço: fica só na memória */ }
}
function esquecer(id) {
  delete memoria[id]
  try { localStorage.removeItem(chaveLocal(id)) } catch { /* nada */ }
}
const valido = (c) => Boolean(c?.lidoEm) && Date.now() - c.lidoEm < VALIDADE_MS

async function lerDoc(id, forcar = false) {
  if (!forcar) {
    if (valido(memoria[id])) return memoria[id].doc
    const local = lerLocal(id)
    if (valido(local)) { memoria[id] = local; return local.doc }
  }
  if (emVoo[id]) return emVoo[id]
  if (forcar && modoTesteAtivo()) await apagarCopia(`doc:colecoes/${id}`)
  emVoo[id] = (async () => {
    const contexto = await obterContextoFirestore()
    if (!contexto) return null
    const { doc, getDoc } = contexto.firestore
    const snap = await getDoc(doc(contexto.db, 'colecoes', id))
    const dados = snap.exists() ? snap.data() : null
    guardar(id, dados) // inclusive "não existe": o catálogo vazio não relê a cada tela
    return dados
  })().finally(() => { delete emVoo[id] })
  return emVoo[id]
}

/* o catálogo: { slug: entrada } ({} sem nenhuma). forcar: o admin, que acabou de mexer */
export async function carregarCatalogoColecoesFirebase({ forcar = false } = {}) {
  if (!firebaseConfigurado) return {}
  const dados = await lerDoc(ID_CATALOGO, forcar)
  return dados?.itens && typeof dados.itens === 'object' ? dados.itens : {}
}

/* uma coleção montada (null = não existe) */
export async function carregarColecaoFirebase(slug, { forcar = false } = {}) {
  if (!firebaseConfigurado || !slug || slug === ID_CATALOGO) return null
  return lerDoc(String(slug), forcar)
}

/* admin: muda entradas do catálogo ({ slug: campos }, mescladas) e a cópia do aparelho junto */
export async function atualizarCatalogoColecoesFirebase(mudancas = {}) {
  if (!firebaseConfigurado || !Object.keys(mudancas).length) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'colecoes', ID_CATALOGO), { itens: mudancas }, { merge: true })
  const atual = memoria[ID_CATALOGO]?.doc?.itens || lerLocal(ID_CATALOGO)?.doc?.itens || {}
  const itens = { ...atual }
  for (const [slug, campos] of Object.entries(mudancas)) itens[slug] = { ...itens[slug], ...campos }
  guardar(ID_CATALOGO, { itens })
  return true
}

/* admin: publica (ou atualiza) uma coleção montada — o documento dela e a linha do catálogo */
export async function salvarColecaoFirebase(colecao, entrada) {
  if (!firebaseConfigurado || !colecao?.slug) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'colecoes', colecao.slug), colecao)
  guardar(colecao.slug, colecao)
  // a linha do catálogo mesclada: a lista de chaves é trocada inteira (lista não se mescla)
  return atualizarCatalogoColecoesFirebase({ [colecao.slug]: entrada })
}

async function removerDoCatalogo(contexto, slug) {
  const { doc, updateDoc, deleteField, FieldPath } = contexto.firestore
  try {
    await updateDoc(doc(contexto.db, 'colecoes', ID_CATALOGO), new FieldPath('itens', slug), deleteField())
  } catch (e) {
    if (e?.code !== 'not-found') throw e // catálogo ainda não existe: nada a tirar
  }
  const itens = { ...(memoria[ID_CATALOGO]?.doc?.itens || {}) }
  delete itens[slug]
  guardar(ID_CATALOGO, { itens })
}

/* admin: tira do ar (a linha do catálogo e, se for montada, o documento dela) */
export async function apagarColecaoFirebase(slug, { montada = true } = {}) {
  if (!firebaseConfigurado || !slug || slug === ID_CATALOGO) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  await removerDoCatalogo(contexto, slug)
  if (montada) {
    const { doc, deleteDoc } = contexto.firestore
    await deleteDoc(doc(contexto.db, 'colecoes', slug))
    esquecer(slug)
  }
  return true
}
