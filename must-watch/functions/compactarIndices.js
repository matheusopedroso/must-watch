/*
 * Compactação do índice dos dubladores (dubladores/{id}.obras), na rotina de domingo (rotina.js),
 * com os documentos que ela JÁ leu: sem leitura a mais. Cada documento com obra "gorda" (campo
 * vazio guardado, foto do dublador repetida em cada obra) é regravado enxuto, UMA vez: depois disso
 * o app já grava assim (src/utils/indiceCompacto.js) e o documento não volta a mudar aqui.
 *
 * A troca é do mapa `obras` inteiro, com a condição de o documento não ter mudado desde a leitura
 * (lastUpdateTime): se alguém gravou no meio, fica para o domingo seguinte. A função
 * espelharVinculos (vinculos.js) não regrava os vínculos, porque eles saem iguais.
 */
const { compactarIndiceDublador, partesDoIndice } = require('./gerado/dublagem.cjs')

/* docs: QueryDocumentSnapshot de dubladores/ → [{ ref, updateTime, dados: { obras, foto } }] dos que mudam */
function planoDeCompactacao(docs = [], agora = Date.now()) {
  const plano = []
  for (const d of docs) {
    // o dividido em partes não passa por aqui: a troca do mapa `obras` inteiro seria no principal, que não tem
    // obras (elas foram enxutas na divisão, e o app já grava enxuto)
    if (partesDoIndice(d.data() || {})) continue
    const r = compactarIndiceDublador(d.data() || {}, agora)
    if (!r.mudou) continue
    plano.push({ id: d.id, ref: d.ref, updateTime: d.updateTime, dados: { obras: r.obras, ...(r.foto ? { foto: r.foto } : {}) } })
  }
  return plano
}

/* a lista de documentos já com as obras enxutas, para o resto da rotina usar (mesma leitura) */
function comCompactacao(docs = [], plano = []) {
  if (!plano.length) return docs
  const porId = new Map(plano.map((p) => [p.id, p.dados]))
  return docs.map((d) => {
    const novo = porId.get(d.id)
    if (!novo) return d
    const dados = { ...(d.data() || {}), ...novo }
    return { id: d.id, ref: d.ref, updateTime: d.updateTime, data: () => dados }
  })
}

async function gravarCompactacao(db, plano = []) {
  let falhas = 0
  const escritor = db.bulkWriter()
  for (const p of plano) {
    const condicao = p.updateTime ? { lastUpdateTime: p.updateTime } : undefined
    escritor.update(p.ref, p.dados, condicao).catch(() => { falhas++ })
  }
  await escritor.close()
  return { compactados: plano.length - falhas, falhas }
}

module.exports = { planoDeCompactacao, comCompactacao, gravarCompactacao }
