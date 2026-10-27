/*
 * Amostras de voz do dublador (página da pessoa → "Ouvir"): áudios curtos no Storage
 * (amostras/{pessoa}/…mp3, enviados pelo próprio app) e trechos de vídeos do YouTube, em
 * pessoas/{id}.amostras. Regra única no app e aqui (src/utils/amostrasVoz.js, via gerado/dublagem.cjs).
 *
 * Grava pelo servidor, para o admin e para o EDITOR (que não grava direto no Firestore):
 *   - admin: troca a lista (soma, tira, muda a legenda)
 *   - editor (editores/{uid}.ativo, lido a cada chamada): só SOMA — tudo que estava continua;
 *     até MAX_NOVAS_EDITOR por chamada e o mesmo intervalo entre chamadas das dublagens
 * Áudio que sai da lista (só o admin tira) é apagado do Storage na mesma chamada; áudio guardado
 * na pasta de outra pessoa não entra.
 * 1 leitura (o documento da pessoa) + 1 gravação por chamada (+ 1 e 1 do editor).
 */
const { limparAmostras, soSomou, audiosQueSairam, MAX_AMOSTRAS } = require('./gerado/dublagem.cjs')
const { podeTentar } = require('./editores')

const MAX_NOVAS_EDITOR = 3
// id do TMDB ou o id da pessoa sem TMDB ("mw-nome", src/utils/pessoaLocal.js)
const ID_PESSOA = /^(\d{1,10}|mw-[a-z0-9-]{1,140})$/

/* → o erro (texto) ou null: o que o editor pode mandar, comparado com o que está gravado */
function conferirEditor(antes, depois) {
  if (!soSomou(antes, depois)) return 'Só o admin tira amostras: peça pelo Reportar.'
  if (depois.length - antes.length > MAX_NOVAS_EDITOR) return `No máximo ${MAX_NOVAS_EDITOR} amostras novas por vez.`
  return null
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { FieldValue } = require('firebase-admin/firestore')

  exports.salvarAmostrasVoz = onCall({ ...REGION_OPTIONS, maxInstances: 5 }, async (request) => {
    const uid = request.auth?.uid
    if (!uid) throw new HttpsError('unauthenticated', 'Entre com a sua conta.')
    const admin = request.auth.token?.admin === true
    const pessoaId = String(request.data?.pessoaId || '')
    const brutas = request.data?.amostras
    if (!ID_PESSOA.test(pessoaId) || !Array.isArray(brutas) || brutas.length > MAX_AMOSTRAS * 2) {
      throw new HttpsError('invalid-argument', 'Pedido inválido.')
    }

    if (!admin) {
      const refEditor = db.doc(`editores/${uid}`)
      const editor = await refEditor.get()
      if (!editor.exists || editor.data().ativo !== true) throw new HttpsError('permission-denied', 'Só o admin e os editores.')
      if (!podeTentar(editor.data(), 'ultimaAmostra')) throw new HttpsError('resource-exhausted', 'Calma: espere uns segundos entre uma gravação e outra.')
      await refEditor.set({ ultimaAmostra: Date.now() }, { merge: true })
    }

    const ref = db.doc(`pessoas/${pessoaId}`)
    const antes = limparAmostras((await ref.get()).data()?.amostras)
    const amostras = limparAmostras(brutas, { pessoaId })
    if (!admin) {
      const erro = conferirEditor(antes, amostras)
      if (erro) throw new HttpsError('permission-denied', erro)
    }
    await ref.set({ amostras: amostras.length ? amostras : FieldValue.delete(), atualizadoEm: Date.now() }, { merge: true })
    // o áudio que saiu da lista sai do Storage (falhar aqui não desfaz a lista: fica só o arquivo)
    const sairam = audiosQueSairam(antes, amostras)
    if (sairam.length) {
      const { getStorage } = require('firebase-admin/storage')
      const bucket = getStorage().bucket()
      await Promise.all(sairam.map((c) => bucket.file(c).delete({ ignoreNotFound: true }).catch(() => null)))
    }
    return { amostras }
  })
}

module.exports = { registrar, conferirEditor, ID_PESSOA, MAX_NOVAS_EDITOR }
