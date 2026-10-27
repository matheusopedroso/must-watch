/*
 * Firebase Storage — o áudio das amostras de voz (amostras/{pessoa}/{código}.mp3, utils/amostrasVoz.js).
 * Admin e editores enviam (storage.rules); a lista (pessoas/{id}.amostras) e o apagar ficam com o
 * servidor (functions/amostrasVoz.js). Caminho novo a cada envio: o arquivo nunca muda, então pode
 * ficar em cache por um ano. → o link para tocar.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'

export async function enviarAudioAmostraFirebase(caminho, mp3) {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  const contexto = await obterContextoStorage()
  if (!contexto) throw new Error('Sem conexão com o servidor agora.')
  const { storage, api } = contexto
  const ref = api.ref(storage, caminho)
  await api.uploadBytes(ref, mp3, { contentType: 'audio/mpeg', cacheControl: 'public, max-age=31536000, immutable' })
  return api.getDownloadURL(ref)
}
