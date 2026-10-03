/*
 * Firebase Storage — fotos de pessoas enviadas pelo admin.
 * Caminho fixo por pessoa (pessoas/{id}.webp): enviar de novo substitui a anterior.
 * O link leva ?v= para o navegador/CDN não mostrar a foto antiga em cache.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'

export async function enviarFotoPessoaFirebase(pessoaId, arquivo) {
  if (!firebaseConfigurado || !pessoaId || !arquivo) return null
  const contexto = await obterContextoStorage()
  if (!contexto) return null
  const { storage, api } = contexto
  const ref = api.ref(storage, `pessoas/${encodeURIComponent(String(pessoaId))}.webp`)
  await api.uploadBytes(ref, arquivo, {
    contentType: 'image/webp',
    cacheControl: 'public, max-age=31536000',
  })
  const url = await api.getDownloadURL(ref)
  return `${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}`
}
