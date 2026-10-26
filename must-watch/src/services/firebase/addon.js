/*
 * Firebase — o link do addon do Stremio e do Nuvio (Configurações → Conectar).
 * Quem cria e troca é a Cloud Function addonLink (functions/addon.js); o app só lê o endereço
 * guardado em usuarios/{uid}/configuracoes/addon para mostrar.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore, obterUsuarioFirebase } from './base.js'

/* o endereço do manifesto, ou null (ainda não gerou, ou sem conta) */
export async function lerLinkDoAddon() {
  if (!firebaseConfigurado) return null
  const usuario = await obterUsuarioFirebase()
  const contexto = usuario && (await obterContextoFirestore())
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'usuarios', usuario.uid, 'configuracoes', 'addon'))
  const url = snap.exists() ? snap.data()?.url : null
  return typeof url === 'string' && url.startsWith('https://') ? url : null
}

/* cria (ou troca: o link antigo para de funcionar) → o endereço novo */
export const gerarLinkDoAddon = async () => (await chamarFuncaoFirebase('addonLink', { acao: 'gerar' }))?.url || null

/* apaga o link: os catálogos somem dos apps */
export const desligarAddon = () => chamarFuncaoFirebase('addonLink', { acao: 'desligar' })
