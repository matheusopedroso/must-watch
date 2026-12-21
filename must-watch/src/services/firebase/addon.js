/*
 * Firebase — o link do addon do Stremio e do Nuvio (Configurações → Conectar).
 * Quem cria e troca é a Cloud Function addonLink (functions/addon.js); o app só lê o endereço
 * guardado em usuarios/{uid}/configuracoes/addon para mostrar. No mesmo documento, `comecados`:
 * o que a pessoa abriu no Stremio/Nuvio, para o "Terminou de ver?" da Início.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore, obterUsuarioFirebase } from './base.js'

async function referencia() {
  if (!firebaseConfigurado) return null
  const usuario = await obterUsuarioFirebase()
  const contexto = usuario && (await obterContextoFirestore())
  return contexto ? { contexto, ref: contexto.firestore.doc(contexto.db, 'usuarios', usuario.uid, 'configuracoes', 'addon') } : null
}

/* o documento numa leitura só: { url, comecados } (o "Terminou de ver?" usa os dois) */
export async function lerAddon() {
  const alvo = await referencia()
  if (!alvo) return { url: null, comecados: {} }
  const snap = await alvo.contexto.firestore.getDoc(alvo.ref)
  const dados = snap.exists() ? snap.data() || {} : {}
  const url = typeof dados.url === 'string' && dados.url.startsWith('https://') ? dados.url : null
  const comecados = dados.comecados && typeof dados.comecados === 'object' ? dados.comecados : {}
  return { url, comecados }
}

/* o endereço do manifesto, ou null (ainda não gerou, ou sem conta) */
export const lerLinkDoAddon = async () => (await lerAddon()).url

/* tira "começou" respondidos ou vencidos (uma gravação para todos) */
export async function apagarComecados(chaves = []) {
  if (!chaves.length) return
  const alvo = await referencia()
  if (!alvo) return
  const { updateDoc, FieldPath, deleteField } = alvo.contexto.firestore
  // FieldPath: a chave tem ":" (serie:1399:s1e3), que no caminho com pontos precisaria de escape
  const [primeiro, ...resto] = chaves.flatMap((c) => [new FieldPath('comecados', c), deleteField()])
  await updateDoc(alvo.ref, primeiro, ...resto)
}

/* "Ainda não" (a Início para de perguntar; o título fica na página Começados): adiadoEm em cada um, numa gravação */
export async function adiarComecados(chaves = [], agora = Date.now()) {
  if (!chaves.length) return
  const alvo = await referencia()
  if (!alvo) return
  const { updateDoc, FieldPath } = alvo.contexto.firestore
  const [primeiro, ...resto] = chaves.flatMap((c) => [new FieldPath('comecados', c, 'adiadoEm'), agora])
  await updateDoc(alvo.ref, primeiro, ...resto)
}

/* cria (ou troca: o link antigo para de funcionar) → o endereço novo */
export const gerarLinkDoAddon = async () => (await chamarFuncaoFirebase('addonLink', { acao: 'gerar' }))?.url || null

/* apaga o link: os catálogos somem dos apps */
export const desligarAddon = () => chamarFuncaoFirebase('addonLink', { acao: 'desligar' })
