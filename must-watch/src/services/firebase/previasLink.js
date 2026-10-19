/*
 * Firebase Storage — a imagem da prévia do link da página de uma voz (Admin → Divulgação → Cartões,
 * formato "Prévia do link"). Caminho fixo por pessoa: previas/ator/{id}.jpg; publicar de novo
 * substitui. Quem lê é functions/previaLink.js, que põe a imagem nas tags do link /ator/{id}
 * (sem ela, a prévia segue com a foto). Regras em storage.rules: só o admin grava.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'

export const caminhoDaPrevia = (pessoaId) => `previas/ator/${encodeURIComponent(String(pessoaId))}.jpg`

async function contexto() {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  const ctx = await obterContextoStorage()
  if (!ctx) throw new Error('Sem conexão com o servidor agora.')
  return ctx
}

export async function publicarPreviaLinkFirebase(pessoaId, jpeg) {
  if (!pessoaId || !jpeg) throw new Error('Escolha a voz antes.')
  const { storage, api } = await contexto()
  await api.uploadBytes(api.ref(storage, caminhoDaPrevia(pessoaId)), jpeg, {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=3600',
  })
}

export async function removerPreviaLinkFirebase(pessoaId) {
  const { storage, api } = await contexto()
  await api.deleteObject(api.ref(storage, caminhoDaPrevia(pessoaId)))
}
