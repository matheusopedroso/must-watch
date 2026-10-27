/* Stub de services/firebase/base.js para os testes: Firebase "não configurado" */
export const firebaseConfigurado = false
export async function obterContextoFirestore() {
  return null
}
export const idDocumento = (chave) => encodeURIComponent(String(chave))
export async function chamarFuncaoFirebase() {
  throw new Error('Cloud Functions indisponíveis nos testes')
}
