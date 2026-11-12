/*
 * O índice dos tópicos do DubLanet (indices/dublanet + partes; montado pelo GitHub Actions,
 * scripts/indiceDublanet.mjs): lido só quando o admin precisa (o título incompleto, o Importar
 * dublagem), uma vez por sessão — 1 leitura + 1 por parte (2 ou 3).
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { entradasDoIndice } from '@/utils/indiceDublanet'

let promessa = null

export function carregarIndiceDublanetFirebase() {
  if (!firebaseConfigurado) return Promise.resolve([])
  if (!promessa) {
    promessa = (async () => {
      const contexto = await obterContextoFirestore()
      if (!contexto) return []
      const { doc, getDoc } = contexto.firestore
      const meta = (await getDoc(doc(contexto.db, 'indices', 'dublanet'))).data() || {}
      const partes = Math.min(Number(meta.partes) || 0, 10)
      if (!partes) return []
      const docs = await Promise.all(Array.from({ length: partes }, (_, i) => getDoc(doc(contexto.db, 'indices', `dublanet-${i}`))))
      return entradasDoIndice(docs.map((d) => d.data()))
    })().catch((erro) => {
      promessa = null // tenta de novo na próxima vez
      throw erro
    })
  }
  return promessa
}
