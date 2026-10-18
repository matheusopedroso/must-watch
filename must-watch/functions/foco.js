/*
 * Admin → Uso: quantos escolheram cada foco do app (organizar, dublagem, os dois).
 *
 * O foco fica em usuarios/{uid}/configuracoes/preferencias.foco ('' = ainda não escolheu;
 * src/utils/foco.js). Aqui só se CONTA, com agregação (count) no grupo "configuracoes": cada
 * contagem custa 1 leitura a cada 1.000 contas, e nenhum documento de usuário é lido.
 * Precisa do índice do campo no escopo de grupo (firestore.indexes.json → configuracoes.foco).
 * Contas que não mexeram em nada desde que o foco entrou ainda não têm o campo e não aparecem.
 */
const VALORES = { organizar: 'organizar', dublagem: 'dublagem', ambos: 'ambos', semEscolha: '' }

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')

  exports.resumoDoFoco = onCall(REGION_OPTIONS, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin vê o resumo do foco.')
    const grupo = db.collectionGroup('configuracoes')
    const pares = await Promise.all(Object.entries(VALORES).map(async ([chave, valor]) => {
      const snap = await grupo.where('foco', '==', valor).count().get()
      return [chave, snap.data().count]
    }))
    return { ...Object.fromEntries(pares), atualizadoEm: Date.now() }
  })
}

module.exports = { registrar }
