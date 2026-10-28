/*
 * "Voz oficial de": em cada dublador, os atores que ele fez na maioria dos títulos (a regra é a do
 * app, src/utils/vozOficial.js, pelo gerado/dublagem.cjs). Montado pela rotina semanal (rotina.js)
 * com os documentos de dubladores/ que ela JÁ leu: nenhuma leitura a mais.
 *
 *   dubladores/{id}.vozOficial → [{ id, nome, n, total }]   (até 8, do ator com mais títulos)
 *
 * Grava só onde mudou (a maior parte dos dubladores não muda de uma semana para a outra) e apaga
 * o campo de quem deixou de ter. A página do dublador já lê esse documento: a linha da ficha sai
 * de graça.
 */
const { vozesOficiais } = require('./gerado/dublagem.cjs')

const dadosDe = (d) => (typeof d?.data === 'function' ? d.data() : d?.dados) || {}

/* → [{ id, valor }] — valor null apaga o campo */
function mudancasDaVozOficial(docsDubladores = []) {
  const novas = vozesOficiais(docsDubladores)
  const mudancas = []
  for (const d of docsDubladores) {
    const atual = dadosDe(d).vozOficial
    const nova = novas.get(d.id) || null
    const antes = Array.isArray(atual) && atual.length ? JSON.stringify(atual) : null
    const depois = nova ? JSON.stringify(nova) : null
    if (antes !== depois) mudancas.push({ id: d.id, valor: nova })
  }
  return { mudancas, comVozOficial: novas.size, atores: [...novas.values()].reduce((n, l) => n + l.length, 0) }
}

async function gravarVozOficial(db, docsDubladores) {
  const { FieldValue } = require('firebase-admin/firestore')
  const { mudancas, comVozOficial, atores } = mudancasDaVozOficial(docsDubladores)
  let falhas = 0
  if (mudancas.length) {
    const escritor = db.bulkWriter()
    for (const m of mudancas) {
      escritor.update(db.collection('dubladores').doc(m.id), { vozOficial: m.valor || FieldValue.delete() }).catch(() => { falhas++ })
    }
    await escritor.close()
  }
  return { dubladores: comVozOficial, atores, gravados: mudancas.length - falhas, falhas }
}

module.exports = { mudancasDaVozOficial, gravarVozOficial }
