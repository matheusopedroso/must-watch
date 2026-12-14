/*
 * O consumo do Firestore HORA A HORA num dia da cota (o dia vira à meia-noite do Pacífico), pelo Cloud Monitoring
 * (não lê o banco): para achar quem gastou. Workflow manual "Consumo por hora".
 *   node scripts/consumoPorHora.cjs [--dia 2026-12-13]   (sem --dia: o dia da cota de hoje)
 * Mostra cada hora em Brasília, com as leituras, gravações e exclusões, e os PEDIDOS do dia por método da API
 * (GetDocument: a borda e a REST; Listen/RunQuery: o app no navegador; BatchGetDocuments/RunQuery: as funções).
 */
const path = require('node:path')
const fs = require('node:fs')

async function principal() {
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { serie, tokenDoGoogle } = require(path.join(__dirname, '..', 'functions', 'consumoFirestore.js'))
  const i = process.argv.indexOf('--dia')
  const dia = i >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(process.argv[i + 1]) ? process.argv[i + 1] : g.diaDaCota(Date.now())
  const credenciais = process.env.GOOGLE_APPLICATION_CREDENTIALS ? JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8')) : {}
  const projeto = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || credenciais.project_id
  const inicio = g.meiaNoiteDaCota(dia)
  const fim = Math.min(inicio + 24 * 3600_000, Date.now())
  const token = await tokenDoGoogle()
  const metricas = { leituras: 'read_count', gravacoes: 'write_count', exclusoes: 'delete_count' }
  const porHora = new Map()
  for (const [nome, m] of Object.entries(metricas)) {
    for (const [t, n] of await serie({ projeto, token, metrica: `firestore.googleapis.com/document/${m}`, inicio, fim, periodo: 3600 })) {
      // o ponto marca o FIM da janela: a hora é a do começo
      const hora = new Date(t - 3600_000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', hour: '2-digit' })
      porHora.set(hora, { ...(porHora.get(hora) || {}), [nome]: n })
    }
  }
  const linhas = [...porHora].map(([h, v]) => `| ${h}h | ${v.leituras || 0} | ${v.gravacoes || 0} | ${v.exclusoes || 0} |`)
  const total = [...porHora.values()].reduce((s, v) => ({ l: s.l + (v.leituras || 0), g: s.g + (v.gravacoes || 0) }), { l: 0, g: 0 })
  // os pedidos do dia por método da API (conta pedidos, não documentos: um RunQuery pode ler muitos)
  const porMetodo = new Map()
  try {
    for (const [, n, metodo] of await serie({ projeto, token, metrica: 'firestore.googleapis.com/api/request_count', inicio, fim, periodo: Math.max(60, Math.floor((fim - inicio) / 1000)), agruparPor: 'metric.label.api_method', nome: (s) => s.metric?.labels?.api_method || '?' })) {
      porMetodo.set(metodo, (porMetodo.get(metodo) || 0) + n)
    }
  } catch (erro) {
    console.log(`(sem os pedidos por método: ${erro?.message || erro})`)
  }
  const metodos = [...porMetodo].sort((a, b) => b[1] - a[1]).map(([m, n]) => `| ${m.replace(/^google\.firestore\.v1\.Firestore\./, '')} | ${n} |`)
  // os pedidos por método HORA A HORA (os 6 métodos do dia que mais pediram): mostra quem fez o pico daquela hora
  const curto = (m) => m.replace(/^google\.firestore\.v1\.Firestore\./, '')
  const principais = [...porMetodo].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m]) => m)
  const metodoPorHora = new Map()
  try {
    if (principais.length) {
      for (const [t, n, metodo] of await serie({ projeto, token, metrica: 'firestore.googleapis.com/api/request_count', inicio, fim, periodo: 3600, agruparPor: 'metric.label.api_method', nome: (s) => s.metric?.labels?.api_method || '?' })) {
        const hora = new Date(t - 3600_000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', hour: '2-digit' })
        const linha = metodoPorHora.get(hora) || {}
        linha[metodo] = (linha[metodo] || 0) + n
        metodoPorHora.set(hora, linha)
      }
    }
  } catch (erro) {
    console.log(`(sem os pedidos por hora: ${erro?.message || erro})`)
  }
  const porHoraMetodo = metodoPorHora.size ? ['', '### Pedidos por hora e método', '', `| Hora | ${principais.map(curto).join(' | ')} |`, `|---|${principais.map(() => '---:').join('|')}|`,
    ...[...metodoPorHora].sort(([a], [b]) => a.localeCompare(b)).map(([h, v]) => `| ${h}h | ${principais.map((m) => v[m] || 0).join(' | ')} |`)] : []
  const texto = [`## Consumo por hora: dia da cota ${dia} (horário de Brasília)`, '', `Total: ${total.l} leituras, ${total.g} gravações`, '', '| Hora | Leituras | Gravações | Exclusões |', '|---|---:|---:|---:|', ...linhas, '', '### Pedidos do dia por método', '', '| Método | Pedidos |', '|---|---:|', ...metodos, ...porHoraMetodo].join('\n')
  console.log(texto)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto)
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
