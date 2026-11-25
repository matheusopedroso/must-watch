/*
 * Firebase — a Agenda de posts (Admin → Divulgação → Agenda): o padrão da semana (agendaPosts/config),
 * cada semana (agendaPosts/{segunda}: o post de cada dia), as imagens (Storage: posts/{dia}-{tipo}-{n}.jpg,
 * leitura aberta: quem baixa é o Zernio) e as chamadas ao servidor que conversa com o Zernio
 * (functions/agendaTikTok.js). Só o admin (firestore.rules, storage.rules). Regras: utils/agendaPosts.js.
 * Custo: 2 leituras ao abrir (o padrão e a semana); 1 gravação por mudança de um dia.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore, obterContextoStorage } from './base.js'

const COLECAO = 'agendaPosts'
const semConexao = () => new Error('Sem conexão com o servidor agora.')
async function contexto() {
  if (!firebaseConfigurado) throw semConexao()
  const ctx = await obterContextoFirestore()
  if (!ctx) throw semConexao()
  return ctx
}

export async function lerAgendaConfigFirebase() {
  const { db, firestore: { doc, getDoc } } = await contexto()
  const snap = await getDoc(doc(db, COLECAO, 'config'))
  return snap.exists() ? snap.data() : {}
}

export async function salvarAgendaConfigFirebase({ padrao, horario, horarioB = '' }) {
  const { db, firestore: { doc, setDoc } } = await contexto()
  // horarioB: o 2º horário do teste A/B (vazio = sem teste: utils/agendaPosts.js → horarioDoDia)
  await setDoc(doc(db, COLECAO, 'config'), { padrao, horario, horarioB, atualizadoEm: Date.now() }, { merge: true })
}

/* { dias: { "2026-11-23": post } } da semana que começa na segunda dada */
export async function lerSemanaFirebase(segunda) {
  const { db, firestore: { doc, getDoc } } = await contexto()
  const snap = await getDoc(doc(db, COLECAO, String(segunda)))
  return snap.exists() ? snap.data() : { dias: {} }
}

/*
 * O post de um dia, inteiro (substitui o do dia; os outros dias ficam como estão). Pelo caminho do
 * campo (FieldPath), porque o dia tem hífen; sem documento ainda, cria.
 */
export async function salvarDiaFirebase(segunda, dia, post) {
  const { db, firestore: { doc, updateDoc, setDoc, FieldPath } } = await contexto()
  const ref = doc(db, COLECAO, String(segunda))
  try {
    await updateDoc(ref, new FieldPath('dias', dia), post, 'atualizadoEm', Date.now())
  } catch (erro) {
    if (erro?.code !== 'not-found') throw erro
    await setDoc(ref, { segunda: String(segunda), dias: { [dia]: post }, atualizadoEm: Date.now() }, { merge: true })
  }
}

/* a imagem de um post (JPEG) → o endereço público dela (o Zernio baixa por ele) */
export async function enviarImagemDoPostFirebase(nome, jpeg) {
  if (!firebaseConfigurado) throw semConexao()
  const ctx = await obterContextoStorage()
  if (!ctx) throw semConexao()
  const { storage, api } = ctx
  const ref = api.ref(storage, `posts/${nome}`)
  await api.uploadBytes(ref, jpeg, { contentType: 'image/jpeg', cacheControl: 'public, max-age=3600' })
  return api.getDownloadURL(ref)
}

export const configurarZernioFirebase = (dados = {}) => chamarFuncaoFirebase('zernioConfigurar', dados)
export const agendarPostsTikTokFirebase = (semana, { dias, testar = false } = {}) => chamarFuncaoFirebase('agendarPostsTikTok', { semana, dias, testar })
export const cancelarPostTikTokFirebase = (semana, dia) => chamarFuncaoFirebase('cancelarPostTikTok', { semana, dia })
export const situacaoPostsTikTokFirebase = (semana) => chamarFuncaoFirebase('situacaoPostsTikTok', { semana })
