/*
 * Firebase — o link do calendário de estreias (Configurações → Avisos).
 * Quem cria e troca é a Cloud Function calendarioLink (functions/calendario.js); o app só lê o
 * endereço guardado em usuarios/{uid}/configuracoes/calendario para mostrar (1 leitura ao abrir o cartão).
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore, obterUsuarioFirebase } from './base.js'

/* o endereço do .ics, ou null (ainda não gerou, ou sem conta) */
export async function lerLinkDoCalendario() {
  if (!firebaseConfigurado) return null
  const usuario = await obterUsuarioFirebase()
  const contexto = usuario && (await obterContextoFirestore())
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'usuarios', usuario.uid, 'configuracoes', 'calendario'))
  const url = snap.exists() ? snap.data()?.url : null
  return typeof url === 'string' && url.startsWith('https://') ? url : null
}

/* cria (ou troca: o link antigo para de funcionar) → o endereço novo */
export const gerarLinkDoCalendario = async () => (await chamarFuncaoFirebase('calendarioLink', { acao: 'gerar' }))?.url || null

/* apaga o link: o calendário assinado para de receber novidades */
export const desligarCalendario = () => chamarFuncaoFirebase('calendarioLink', { acao: 'desligar' })
