import { firebaseConfigurado, obterContextoFirestore, chamarFuncaoFirebase } from './base.js'
import { lerGradePluto } from '@/utils/pluto'
import { modoTesteAtivo, apagarCopia } from '@/services/modoTeste'

/*
 * Pluto TV no app, dois documentos (1 leitura cada, guardados no aparelho por 30 min):
 *   pluto/grade   o que passa nas próximas 12 horas (função plutoGrade, a cada 3 horas)
 *   pluto/canais  canais FIXOS cadastrados pelo admin: título com canal próprio, sempre no ar
 *                 { titulos: { "serie:1234": { slug, nome, titulo, poster, em } } }
 *                 (titulo e poster: para a lista do admin não precisar ir ao TMDB)
 * Assim, abrir vários títulos não relê nada.
 */
const VALIDADE_MS = 30 * 60 * 1000
const memoria = {} // id -> { lidoEm, doc }
const emVoo = {}

const chaveLocal = (id) => `mustwatch:pluto-${id}`
function lerLocal(id) {
  try { return JSON.parse(localStorage.getItem(chaveLocal(id)) || 'null') } catch { return null }
}
function guardarLocal(id, valor) {
  try { localStorage.setItem(chaveLocal(id), JSON.stringify(valor)) } catch { /* sem espaço: fica só na memória */ }
}
function esquecer(id) {
  delete memoria[id]
  try { localStorage.removeItem(chaveLocal(id)) } catch { /* nada */ }
}
const valido = (c) => Boolean(c?.lidoEm) && Date.now() - c.lidoEm < VALIDADE_MS

// lê pluto/{id} (com cache); devolve os dados crus ou null
async function lerDocPluto(id, forcar = false) {
  if (!forcar) {
    if (valido(memoria[id])) return memoria[id].doc
    const local = lerLocal(id)
    if (valido(local)) { memoria[id] = local; return local.doc }
  }
  if (emVoo[id]) return emVoo[id]
  // modo de teste: a cópia do aparelho guardaria a versão antiga (ou "não existe") para sempre
  if (forcar && modoTesteAtivo()) await apagarCopia(`doc:pluto/${id}`)
  emVoo[id] = (async () => {
    const contexto = await obterContextoFirestore()
    if (!contexto) return null
    const { doc, getDoc } = contexto.firestore
    const snap = await getDoc(doc(contexto.db, 'pluto', id))
    const dados = snap.exists() ? snap.data() : null
    memoria[id] = { lidoEm: Date.now(), doc: dados }
    guardarLocal(id, memoria[id]) // inclusive "não existe": não relê a cada título
    return dados
  })().finally(() => { delete emVoo[id] })
  return emVoo[id]
}

export async function carregarGradePlutoFirebase({ forcar = false } = {}) {
  if (!firebaseConfigurado) return null
  return lerGradePluto(await lerDocPluto('grade', forcar))
}

// canais fixos: { chaveDoTitulo: { slug, nome, titulo, poster, em } }
export async function carregarCanaisFixosPlutoFirebase({ forcar = false } = {}) {
  if (!firebaseConfigurado) return {}
  const dados = await lerDocPluto('canais', forcar)
  return dados?.titulos && typeof dados.titulos === 'object' ? dados.titulos : {}
}

/*
 * Admin: define (ou tira, com canal null) o canal fixo de um título.
 * canal: { slug, nome, titulo, poster }. Atualiza o cache do aparelho sem reler.
 */
export async function salvarCanalFixoPlutoFirebase(chave, canal) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, updateDoc, deleteField, FieldPath } = contexto.firestore
  const ref = doc(contexto.db, 'pluto', 'canais')
  const atual = await carregarCanaisFixosPlutoFirebase()
  let titulos
  if (canal?.slug) {
    const texto = (v, max) => String(v || '').trim().slice(0, max) || null
    const entrada = {
      slug: String(canal.slug).slice(0, 120),
      nome: texto(canal.nome, 80),
      titulo: texto(canal.titulo, 200),
      poster: texto(canal.poster, 300),
      em: Date.now(),
    }
    await setDoc(ref, { titulos: { [chave]: entrada } }, { merge: true })
    titulos = { ...atual, [chave]: entrada }
  } else {
    await updateDoc(ref, new FieldPath('titulos', chave), deleteField())
    titulos = { ...atual }
    delete titulos[chave]
  }
  memoria.canais = { lidoEm: Date.now(), doc: { titulos } }
  guardarLocal('canais', memoria.canais)
  return true
}

// admin: pede ao servidor para buscar a grade agora (função plutoAtualizar)
export async function atualizarGradePlutoFirebase() {
  const r = await chamarFuncaoFirebase('plutoAtualizar')
  esquecer('grade')
  return r
}
