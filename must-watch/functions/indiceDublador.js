/*
 * Ler o índice do dublador (dubladores/{id}) no servidor: SEMPRE pela forma expandida.
 * A compactação de domingo (compactarIndices.js → src/utils/indiceCompacto.js) tira de cada obra o que
 * o nome da entrada já diz (chave, tipo, id, atorId) e encurta a imagem do personagem; a volta é exata.
 * Quem lê dubladores/ passa por aqui e vê a obra como sempre foi.
 */
const { dubladorExpandido } = require('./gerado/dublagem.cjs')

/* um documento (snapshot do Firestore ou o leve de lerEmPartes.js) → o leve, com os dados expandidos */
function docExpandido(d) {
  const dados = dubladorExpandido(d.data() || {})
  return { id: d.id, ref: d.ref, updateTime: d.updateTime, exists: d.exists !== false, data: () => dados, get: (campo) => dados?.[campo] }
}

const docsExpandidos = (docs = []) => docs.map(docExpandido)

module.exports = { dubladorExpandido, docExpandido, docsExpandidos }
