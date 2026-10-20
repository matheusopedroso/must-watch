/*
 * Legendas em português dos clássicos em domínio público (utils/dominioPublico.js), enviadas pelo
 * admin na página do filme (titulo/ModalLegendaClassico.vue). Nada de terminal nem de deploy.
 *
 *   indices/legendas  { filmes: { "<id TMDB>": { atraso, falas, versao } } }
 *     → quais filmes têm legenda (para o "legendado" da faixa e do título). UMA leitura por
 *       aparelho por dia (utils/cacheDiario.js), e só quando um clássico aparece na tela.
 *   legendas/<id TMDB> { vtt, atraso, falas, versao }
 *     → o texto da legenda (.vtt, sem o atraso aplicado). UMA leitura ao dar o play, guardada
 *       em memória enquanto o app estiver aberto.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { apagarCopia } from '@/services/modoTeste'
import { cacheDiario } from '@/utils/cacheDiario'

const copiaDoIndice = cacheDiario('mustwatch:legendas')
const textos = new Map() // "<id>:<versao>" → vtt
export const MAX_BYTES_LEGENDA = 800_000 // folga para o limite de 1 MB do documento

export async function carregarIndiceLegendas() {
  const guardado = copiaDoIndice.ler()
  if (guardado) return guardado
  if (!firebaseConfigurado) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'legendas'))
  const filmes = snap.exists() ? (snap.data().filmes || {}) : {}
  if (snap.exists()) copiaDoIndice.guardar(filmes)
  return filmes
}

/* o .vtt de um filme (null se não tiver) */
export async function carregarLegenda(tmdb, versao = 0) {
  const chave = `${tmdb}:${versao}`
  if (textos.has(chave)) return textos.get(chave)
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'legendas', String(tmdb)))
  const vtt = snap.exists() ? snap.data().vtt || null : null
  if (vtt) textos.set(chave, vtt)
  return vtt
}

async function esquecerCopias(tmdb) {
  copiaDoIndice.esquecer()
  await apagarCopia('doc:indices/legendas')
  await apagarCopia(`doc:legendas/${tmdb}`)
}

/*
 * Admin: grava a legenda (ou só o atraso, sem `vtt`) e marca o filme no índice → a entrada do índice.
 * Duas gravações: o documento da legenda e o índice.
 */
export async function salvarLegenda(tmdb, { vtt, atraso = 0, falas = 0 }) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Firebase indisponível')
  const { doc, setDoc } = contexto.firestore
  const id = String(tmdb)
  const entrada = { atraso: Math.round(Number(atraso || 0) * 10) / 10, falas, versao: Date.now() }
  if (vtt && vtt.length > MAX_BYTES_LEGENDA) throw new Error('legenda grande demais')
  const dados = vtt ? { ...entrada, vtt } : entrada
  await setDoc(doc(contexto.db, 'legendas', id), dados, { merge: true })
  await setDoc(doc(contexto.db, 'indices', 'legendas'), { filmes: { [id]: entrada } }, { merge: true })
  await esquecerCopias(id)
  return entrada
}

/* admin: tira a legenda do filme */
export async function removerLegenda(tmdb) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Firebase indisponível')
  const { doc, deleteDoc, updateDoc, deleteField } = contexto.firestore
  const id = String(tmdb)
  await deleteDoc(doc(contexto.db, 'legendas', id))
  await updateDoc(doc(contexto.db, 'indices', 'legendas'), { [`filmes.${id}`]: deleteField() })
  await esquecerCopias(id)
}
