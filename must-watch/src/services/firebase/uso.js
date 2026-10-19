/*
 * "Usou o app hoje": 1 gravação por pessoa por dia, para Admin → Testadores saber quem usa de fato
 * (quantos dias nos últimos 30), e não só a última vez. Grava em usuarios/{uid}/configuracoes/uso
 * → { dias: ['2026-10-19', …], ultimo } (a regra das configurações: cada um só mexe nas suas).
 * O aparelho lembra o último dia gravado (mustwatch:uso-dia): abrir de novo no mesmo dia não grava.
 * Quem chama: App.vue, depois da abertura e ao voltar para o app (quem deixa aberto de um dia para o outro).
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'

const CHAVE = 'mustwatch:uso-dia'
export const hojeLocal = (agora = Date.now()) => new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

let gravando = null
export async function registrarUsoDoDia(uid) {
  if (!firebaseConfigurado || !uid || gravando) return
  const marca = `${uid}|${hojeLocal()}`
  try { if (localStorage.getItem(CHAVE) === marca) return } catch { /* sem localStorage: grava (1 por sessão) */ }
  gravando = (async () => {
    const ctx = await obterContextoFirestore()
    if (!ctx || ctx.auth?.currentUser?.uid !== uid) return
    const { arrayUnion, doc, setDoc } = ctx.firestore
    await setDoc(doc(ctx.db, 'usuarios', uid, 'configuracoes', 'uso'), { dias: arrayUnion(hojeLocal()), ultimo: Date.now() }, { merge: true })
    try { localStorage.setItem(CHAVE, marca) } catch { /* fica só nesta sessão */ }
  })().catch(() => { /* sem rede: tenta na próxima abertura */ }).finally(() => { gravando = null })
  return gravando
}
