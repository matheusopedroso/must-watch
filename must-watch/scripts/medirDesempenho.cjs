/*
 * O desempenho real nos aparelhos (services/desempenho.js → coleção desempenho): o INP (o pior atraso entre tocar e a
 * tela reagir) por tela e por versão, só celular ou tudo. Para achar travadas que só aparecem com dados de verdade.
 * Leituras: 1 por envio (um por aparelho por dia; ~dezenas). NADA é gravado.
 *   node scripts/medirDesempenho.cjs [--dias 7] [--tudo]
 */
const path = require('node:path')
const fs = require('node:fs')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const i = process.argv.indexOf('--dias')
  const dias = i >= 0 ? Number(process.argv[i + 1]) || 7 : 7
  const tudo = process.argv.includes('--tudo')
  const snap = await db.collection('desempenho').where('criadoEm', '>=', Date.now() - dias * 864e5).limit(1000).get()
  const travadas = [] // as travadas (services/desempenho.js → long-animation-frame), com os scripts culpados
  const grupos = new Map() // "tela | versão" → [inp]
  const cargas = new Map()
  let envios = 0
  for (const d of snap.docs) {
    const { aparelho = {}, amostras = [] } = d.data()
    if (!tudo && aparelho.d !== 'cel') continue
    envios++
    for (const a of amostras) {
      const dia = new Date(a.em).toISOString().slice(5, 10)
      if (a.k === 'visita' && Number.isFinite(a.inp)) {
        const k = `${a.t} | ${a.v} | ${dia}`
        grupos.set(k, [...(grupos.get(k) || []), a.inp])
      }
      if (a.k === 'travada') travadas.push({ ...a, cel: aparelho.d })
      if (a.k === 'carga' && Number.isFinite(a.lcp)) {
        const k = `${a.t} | ${a.v}`
        cargas.set(k, [...(cargas.get(k) || []), a.lcp])
      }
    }
  }
  const p = (l, q) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] }
  const linhas = [...grupos.entries()].map(([k, l]) => ({ k, n: l.length, p75: p(l, 0.75), max: Math.max(...l), lentas: l.filter((x) => x > 500).length }))
    .sort((a, b) => b.max - a.max)
  const resumo = [
    `## Desempenho real — ${tudo ? 'todos os aparelhos' : 'celular'}, últimos ${dias} dias (leituras: ${snap.size})`,
    `- Envios: ${envios}`,
    '', '| tela · versão · dia | toques | INP p75 | pior | >500 ms |', '|---|---|---|---|---|',
    ...linhas.slice(0, 40).map((x) => `| ${x.k} | ${x.n} | ${x.p75} | ${x.max} | ${x.lentas} |`),
    '', `### Travadas (${travadas.length}) — as mais longas, com os scripts que mais pesaram`,
    ...travadas.sort((a, b) => b.d - a.d).slice(0, 30).map((x) => `- **${x.t}** · ${x.v} · ${new Date(x.em).toISOString().slice(5, 16)} · ${x.d} ms (bloqueio ${x.b}): ${(x.s || []).map((y) => `${y.d} ms ${y.f || '?'} em ${y.u} (${y.i})`).join(' · ')}`),
  ].join('\n')
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
