/*
 * A rotina de domingo (functions/rotina.js → executarRotina) fora de hora, pelo GitHub Actions
 * (.github/workflows/fotos-wiki.yml, "Run workflow" com "Rodar a rotina dos estúdios agora"): refaz os
 * vínculos e o resumo de todos os estúdios, a busca, a cobertura... — o mesmo da função de domingo.
 * Rodar DEPOIS de publicar as functions: as gravações da rotina disparam a função espelharVinculos, e
 * uma versão antiga dela regravaria os vínculos no formato antigo.
 * Custo: o mesmo da rotina de domingo (lê dubladores/ e dublagens/ inteiras uma vez).
 *   node scripts/rotinaAgora.cjs [--simular]
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS.
 */
const path = require('node:path')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const { executarRotina } = require(path.join(__dirname, '..', 'functions', 'rotina.js'))
  const gravar = !process.argv.includes('--simular')
  const r = await executarRotina(getFirestore(), { gravar })
  console.log(`Rotina ${gravar ? 'gravada' : 'simulada'} (${r.leituras} leituras): ${r.estudios.estudios.length} estúdios, ${r.estudios.falhas} falhas`)
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
