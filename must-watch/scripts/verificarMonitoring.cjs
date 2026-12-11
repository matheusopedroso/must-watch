// TEMPORÁRIO (dez/2026): mostra os pontos de gravação de hoje como a função consumoFirestore monta — para achar a
// contagem dobrada do "uso do dia". Só lê o Cloud Monitoring (nada no banco).
const path = require('node:path')
const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
initializeApp({ credential: applicationDefault() })
const { serie, tokenDoGoogle } = require(path.join(__dirname, '..', 'functions', 'consumoFirestore.js'))
const HORA = 3600_000
;(async () => {
  const projeto = 'filmtoday-1276'
  const token = await tokenDoGoogle()
  const agora = Date.now()
  const horaCheia = Math.floor(agora / HORA) * HORA
  const meiaNoite = (() => { const d = new Date(agora); for (const h of [8, 7]) { const ms = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h); if (ms <= agora) return ms } return agora - 24 * HORA })()
  const metrica = 'firestore.googleapis.com/document/write_count'
  const fechadas = await serie({ projeto, token, metrica, inicio: meiaNoite, fim: horaCheia, periodo: 3600 })
  const periodo = Math.floor((agora - horaCheia) / 1000)
  const resto = periodo >= 60 ? await serie({ projeto, token, metrica, inicio: horaCheia, fim: agora, periodo }) : []
  const f = (ms) => new Date(ms).toISOString().slice(11, 16)
  console.log(`agora ${f(agora)} UTC · hora cheia ${f(horaCheia)} · meia-noite da cota ${f(meiaNoite)} · período do resto ${periodo}s`)
  console.log('fechadas:', fechadas.map(([t, n]) => `${f(t)}=${n}`).join(' '))
  console.log('resto:   ', resto.map(([t, n]) => `${f(t)}=${n}`).join(' '))
  const soma = (l) => l.reduce((s, [t, n]) => (t > meiaNoite ? s + n : s), 0)
  console.log(`soma fechadas=${soma(fechadas)} resto=${soma(resto)} total=${soma(fechadas) + soma(resto)}`)
  const dup = resto.filter(([t]) => t <= horaCheia)
  console.log(`pontos do resto que terminam na hora cheia ou antes (contados 2x): ${dup.map(([t, n]) => `${f(t)}=${n}`).join(' ') || 'nenhum'}`)
})().catch((e) => { console.error(e); process.exitCode = 1 })
