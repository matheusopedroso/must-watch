/*
 * Simula a MIGRAÇÃO DO ANO DA DUBLAGEM (22/12/2026, etapa 2 de docs/superpowers/specs/2026-12-18-ano-da-dublagem-design.md):
 * nas obras com uma versão feita depois do lançamento (indices/redublagens), quantas
 * entradas do índice dos dubladores ganhariam `anoDublagem` e quantos documentos isso grava. NADA é gravado.
 * Leituras: 1 (o índice) + 1 por obra (dublagens/{obra}); as entradas atuais dos dubladores não são lidas (a conta supõe que nenhuma
 * tem o ano ainda: o campo existe desde 18/12 — é o máximo).
 *   node scripts/simularAnoDublagem.cjs [--exemplos 10]
 * Workflow: .github/workflows/simular-ano-dublagem.yml. Saída: o resumo e ano-dublagem.json (artefato).
 */
const path = require('node:path')
const fs = require('node:fs')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { listaDe } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const i = process.argv.indexOf('--exemplos')
  const nExemplos = i >= 0 ? Number(process.argv[i + 1]) || 10 : 10

  // as obras com versão depois do lançamento: o índice das redublagens (1 leitura; a borda da Cloudflare recusa os
  // servidores do GitHub, então aqui é direto no banco)
  const itens = JSON.parse((await db.collection('indices').doc('redublagens').get()).data()?.itens || '[]')
  const alvos = itens.filter(([, , , ano, versoes]) => ano && versoes.some(([, a]) => a && a > ano))
    .map(([curta, titulo, , ano]) => ({ chave: `${curta[0] === 's' ? 'serie' : 'filme'}:${curta.slice(1)}`, titulo, ano }))

  const docs = await db.getAll(...alvos.map((a) => db.collection('dublagens').doc(a.chave)))
  const porDublador = new Map() // id do documento do dublador → entradas que mudam
  const porObra = []
  for (const [n, snap] of docs.entries()) {
    const alvo = alvos[n]
    const dados = snap.exists ? snap.data() : {}
    const versoes = g.normalizarFicha(dados.ficha).versoes
    let entradas = 0
    const dubladores = new Set()
    for (const valor of Object.values(dados.atores || {})) {
      for (const d of listaDe(valor)) {
        const ano = g.anoDaDublagem(d.versoes, versoes, alvo.ano)
        if (!ano) continue
        const id = d.id ? String(d.id) : d.local || g.idLocalDe(d.nome)
        if (!id) continue
        entradas++
        dubladores.add(id)
        porDublador.set(id, (porDublador.get(id) || 0) + 1)
      }
    }
    porObra.push({ ...alvo, existe: snap.exists, entradas, dubladores: dubladores.size })
  }
  const somaPorObra = porObra.reduce((s, o) => s + o.dubladores, 0)
  const entradas = porObra.reduce((s, o) => s + o.entradas, 0)
  const comMudanca = porObra.filter((o) => o.entradas)
  const resumo = [
    '## O ano da dublagem — simulação da migração (nada gravado)',
    `- Obras com versão depois do lançamento: **${alvos.length}** (leituras: ${alvos.length})`,
    `- Obras em que alguma voz ganha o ano: **${comMudanca.length}** (as outras: a voz não tem a versão marcada)`,
    `- Entradas do índice que ganham o ano: **${entradas}**`,
    `- Gravações, uma obra por vez: **${somaPorObra}** · juntando por dublador: **${porDublador.size}**`,
    '', '### Exemplos', ...comMudanca.slice(0, nExemplos).map((o) => `- ${o.titulo} (${o.ano}): ${o.entradas} entradas, ${o.dubladores} dubladores`),
  ].join('\n')
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  fs.writeFileSync('ano-dublagem.json', JSON.stringify({ porObra, dubladores: Object.fromEntries(porDublador) }, null, 1))
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
