/*
 * Conferência das dublagens: dublagens/{obra}.revisao = { status: 'automatica' | 'conferida', em }.
 * As importadas sozinhas (ao abrir o título ou em lote) entram como "automatica"; o admin confere
 * e marca (src/services/firebase/dublagens/obra.js → marcarRevisaoFirebase). As antigas, de antes
 * do campo, a rotina semanal marca uma vez: as que têm autoImport "importado" e nenhuma revisão.
 * Assim a lista "Para conferir" da Auditoria é uma consulta só (revisao.status == 'automatica').
 */
const MAX_POR_RODADA = 2000

function semRevisao(docs = []) {
  return docs
    .filter((d) => {
      const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
      return dados.autoImport?.status === 'importado' && !dados.revisao?.status
    })
    .slice(0, MAX_POR_RODADA)
}

async function marcarAntigasComoAutomaticas(db, docs, agora = Date.now()) {
  const alvo = semRevisao(docs)
  for (let i = 0; i < alvo.length; i += 450) {
    const lote = db.batch()
    for (const d of alvo.slice(i, i + 450)) lote.set(d.ref, { revisao: { status: 'automatica', em: agora } }, { merge: true })
    await lote.commit()
  }
  return { marcadas: alvo.length }
}

module.exports = { semRevisao, marcarAntigasComoAutomaticas, MAX_POR_RODADA }
