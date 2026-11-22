/*
 * Ler uma coleção inteira em partes, guardando só o necessário de cada documento.
 *
 * A rotina de domingo (rotina.js) lia dubladores/ e dublagens/ com um .get() só e guardava os
 * snapshots do Firestore até o fim. Cada snapshot carrega o documento ainda em formato de rede
 * (protobuf) e decodifica tudo de novo a cada .data(); com a base crescendo, isso passou de 1 GiB e
 * a função morreu (V8 sem memória, sinal 6) em 15 e 22/11/2026.
 * Aqui: páginas de `porPagina` documentos (em ordem de id), e de cada um fica só um objeto leve —
 * { id, ref, updateTime, exists, data(), get(campo) } — com os dados decodificados UMA vez.
 * As leituras cobradas são as mesmas (1 por documento); a memória cai e não há decodificação repetida.
 * O mesmo formato que compactarIndices.js já usa (data() devolve sempre o mesmo objeto).
 * Testes em tests/ler-em-partes.test.mjs.
 */
const POR_PAGINA = 400

/* o documento leve: os dados decodificados uma vez, sem o snapshot */
function documentoLeve(snap) {
  const dados = snap.data()
  return {
    id: snap.id,
    ref: snap.ref,
    updateTime: snap.updateTime,
    exists: true,
    data: () => dados,
    get: (campo) => dados?.[campo],
  }
}

/* → { docs: [documentoLeve], size } — a mesma forma de um QuerySnapshot para quem só usa docs/size */
async function lerColecaoEmPartes(db, nome, { porPagina = POR_PAGINA, idDoDocumento } = {}) {
  const porId = idDoDocumento || require('firebase-admin/firestore').FieldPath.documentId()
  const docs = []
  let ultimo = null
  for (;;) {
    let consulta = db.collection(nome).orderBy(porId).limit(porPagina)
    if (ultimo) consulta = consulta.startAfter(ultimo)
    const pagina = await consulta.get()
    for (const snap of pagina.docs) docs.push(documentoLeve(snap))
    if (pagina.docs.length < porPagina) break
    ultimo = pagina.docs[pagina.docs.length - 1]
  }
  return { docs, size: docs.length }
}

module.exports = { lerColecaoEmPartes, documentoLeve, POR_PAGINA }
