/*
 * DEVOLVER À FILA do lote automático (utils/loteDublanet.js → devolverAFila): as N últimas obras tentadas voltam
 * para o início da fila, como versões. Para quando um erro do código tirou obras da fila sem importar.
 *   node scripts/devolverAFila.cjs --ultimas 26 [--gravar]
 * Sem --gravar: só mostra quais voltariam. Custo: 1 leitura (admin/loteDublanet) e, com --gravar, 1 gravação,
 * numa transação; não mexe com a rodada no meio (rodandoAte). Workflow: .github/workflows/devolver-a-fila.yml.
 */
const path = require('node:path')
const fs = require('node:fs')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const i = process.argv.indexOf('--ultimas')
  const quantas = Math.min(200, Math.max(0, Number(i >= 0 ? process.argv[i + 1] : 0) || 0))
  const gravar = process.argv.includes('--gravar')
  if (!quantas) throw new Error('--ultimas N (1 a 200)')

  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const ref = db.doc('admin/loteDublanet')
  const linha = await db.runTransaction(async (t) => {
    const doc = (await t.get(ref)).data() || {}
    if (Number(doc.rodandoAte) > Date.now()) throw new Error('a rodada automática está no meio: tente daqui a pouco')
    const estado = g.lerFila(doc, doc.hoje?.dia || '')
    const antes = estado.fila.length
    const voltam = g.devolverAFila(estado, quantas)
    const { fila, tentadas } = g.filaParaGravar(estado)
    if (gravar && voltam.length) t.update(ref, { fila, tentadas })
    return `${gravar ? 'Devolvidas' : 'Voltariam'} ${voltam.length} obras (fila: ${antes} → ${estado.fila.length}): ${voltam.join(' ')}`
  })
  console.log(linha)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${linha}\n`)
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
