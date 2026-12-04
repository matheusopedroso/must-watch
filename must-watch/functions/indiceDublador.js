/*
 * Ler o índice do dublador (dubladores/{id}) no servidor: SEMPRE pela forma expandida e inteira.
 * A compactação de domingo (compactarIndices.js → src/utils/indiceCompacto.js) tira de cada obra o que
 * o nome da entrada já diz (chave, tipo, id, atorId) e encurta a imagem do personagem; a volta é exata.
 * E o índice grande demais fica EM PARTES (dubladores/{id}/partes/{n}, plano
 * claude/plano-indice-dublador-em-partes.md): quem lê junta as partes antes (comPartes / lerDubladorCompleto).
 * Quem lê dubladores/ passa por aqui e vê a obra como sempre foi. Só quem tem partes custa leituras a mais.
 */
const { dubladorExpandido, juntarPartes, partesDoIndice, partesDoRegistro, REGISTRO_DE_PARTES, agruparPorDocumento } = require('./gerado/dublagem.cjs')

/* um documento (snapshot do Firestore ou o leve de lerEmPartes.js) → o leve, com os dados expandidos */
function docExpandido(d) {
  const dados = dubladorExpandido(d.data() || {})
  return { id: d.id, ref: d.ref, updateTime: d.updateTime, exists: d.exists !== false, data: () => dados, get: (campo) => dados?.[campo] }
}

const docsExpandidos = (docs = []) => docs.map(docExpandido)

/* as partes de um dublador (só se o documento declara partes) */
async function lerPartes(db, id) {
  const q = await db.collection('dubladores').doc(String(id)).collection('partes').get()
  return q.docs.map((d) => d.data() || {})
}

/*
 * documentos de dubladores/ (snapshots ou leves) → os mesmos, e quem tem partes com as obras delas juntas
 * (a forma leve de lerEmPartes.js). Quem não tem partes volta como veio, sem leitura.
 */
async function comPartes(db, docs = []) {
  const saida = []
  for (const d of docs) {
    const dados = d.data() || {}
    if (!partesDoIndice(dados)) { saida.push(d); continue }
    const juntos = juntarPartes(dados, await lerPartes(db, d.id))
    saida.push({ id: d.id, ref: d.ref, updateTime: d.updateTime, exists: true, data: () => juntos, get: (campo) => juntos?.[campo] })
  }
  return saida
}

/* um dublador inteiro e expandido (null se não existe) */
async function lerDubladorCompleto(db, id) {
  const snap = await db.collection('dubladores').doc(String(id)).get()
  if (!snap.exists) return null
  const dados = snap.data() || {}
  return dubladorExpandido(partesDoIndice(dados) ? juntarPartes(dados, await lerPartes(db, id)) : dados)
}

/*
 * Passo 2, as gravações (plano claude/plano-indice-dublador-em-partes.md): quantas partes cada dublador tem.
 * O registro indices/partesDosDubladores (1 leitura por execução) → partesDe(id) → N (0 = não dividido).
 * Na rotina, que já leu os documentos, use partesDosDocs (src/utils/indiceCompacto.js), sem leitura.
 * O Admin SDK passa por cima das regras: quem grava no servidor SEMPRE consulta um dos dois.
 */
async function lerRegistroDePartes(db) {
  const snap = await db.doc(`indices/${REGISTRO_DE_PARTES}`).get()
  return partesDoRegistro(snap.exists ? snap.data() : null)
}

/*
 * Atualizações por campo dentro de `obras` de um dublador, cada uma no documento onde a entrada mora:
 *   itens: [{ chaveIndice, ... }] · pares(item) → [FieldPath, valor, FieldPath, valor…]
 *   → [{ ref, pares }] (um por documento: o principal ou cada parte; N = 0 → só o principal, como sempre)
 */
function atualizacoesPorDocumento(db, id, itens, partes, pares) {
  return [...agruparPorDocumento(String(id), itens, partes)].map(([caminho, doDoc]) => ({ ref: db.doc(caminho), pares: doDoc.flatMap(pares) }))
}

module.exports = { dubladorExpandido, docExpandido, docsExpandidos, comPartes, lerPartes, lerDubladorCompleto, lerRegistroDePartes, atualizacoesPorDocumento }
