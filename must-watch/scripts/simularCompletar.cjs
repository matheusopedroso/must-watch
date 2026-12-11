/*
 * Simula AGORA o "Completar com o DubLanet" no servidor (functions/completarDublanet.js, fase 2): a mesma
 * decisão do navegador, com as fichas guardadas na borda (o vigia guarda as da fila quando o site volta).
 * NADA é gravado. Custo: até MAX leituras da fila + ~11 do índice do DubLanet + 1 dos apelidos; o resto é TMDB e borda.
 *   node scripts/simularCompletar.cjs [--max 25]
 * Workflow: .github/workflows/simular-completar.yml (Actions → Simular o Completar → Run workflow).
 */
const path = require('node:path')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  const i = process.argv.indexOf('--max')
  const max = Math.min(Math.max(Number(i >= 0 ? process.argv[i + 1] : 25) || 25, 1), 100)
  const chaveTmdb = process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1]
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const { contextoDoServidor, simularRodada } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))

  const fila = await db.collection('dublagens').where('faltaDublanet', '==', true).limit(max).get()
  console.log(`Fila "Esperando o DubLanet": ${fila.size} obras lidas (até ${max}).`)
  // só as fichas guardadas na borda: a simulação não incomoda o fórum (as sem cópia são puladas e contadas)
  const ctx = contextoDoServidor(db, { chaveTmdb: chaveTmdb.trim(), soCopia: true })
  const r = await simularRodada(ctx, fila.docs.map((d) => ({ chave: d.id, dados: d.data() })), { pularSemFicha: true })
  console.log('\n== Simulação (nada gravado) ==')
  console.log(`Obras decididas: ${r.obras}${r.parou ? ` (parou: ${r.parou === 'dublanet-fora' ? 'o DubLanet não respondeu e a ficha não estava guardada' : 'orçamento'})` : ''}`)
  console.log(`Por resultado: ${JSON.stringify(r.porStatus)}`)
  console.log(`Vozes novas: ${r.vozes} · divergências: ${r.divergencias}`)
  console.log(`Gravaria: ${r.gravacoes} documentos ≈ ${r.custo} na franquia (com o espelho) — orçamento do dia: 6.000`)
  console.log('\nExemplos:')
  for (const e of r.exemplos) console.log(`  · ${e}`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    require('node:fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## Completar com o DubLanet no servidor — simulação (nada gravado)', '',
      `- Fila lida: **${fila.size}** · decididas: **${r.obras}**${r.parou ? ` (parou: ${r.parou})` : ''}`,
      `- Por resultado: \`${JSON.stringify(r.porStatus)}\``,
      `- Vozes novas: **${r.vozes}** · divergências: **${r.divergencias}**`,
      `- Gravaria **${r.gravacoes}** documentos ≈ **${r.custo}** na franquia (orçamento do dia: 6.000)`, '',
      ...r.exemplos.map((e) => `- ${e}`), '',
    ].join('\n'))
  }
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
