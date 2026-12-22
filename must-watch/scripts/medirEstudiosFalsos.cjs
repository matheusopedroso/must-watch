/*
 * Mede os ESTÚDIOS FALSOS (22/12/2026): nomes que entraram como estúdio de uma versão da ficha sem ser estúdio de
 * dublagem — e viraram página de estúdio ("Um Novato na Máfia", "Temporada 7", "Disney+"). Lê só indices/estudios
 * (1 leitura) e separa cada nome em: rótulo de versão (temporada, fase, trailer…), canal/plataforma, suspeito (cara de
 * título de filme: sem palavra de estúdio, 1 obra) e estúdio. NADA é gravado.
 *   node scripts/medirEstudiosFalsos.cjs
 * Workflow: .github/workflows/medir-estudios-falsos.yml. A lista inteira no artefato estudios-falsos.json.
 */
const path = require('node:path')
const fs = require('node:fs')

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const ROTULO = /\b(temporadas?|fase|trailer|piloto|redublagem|dublagem original|versao|vers[aã]o|eps?\.?|episodios?|parte|filme|1a dub|dub)\b|^\d+\s*[aªº°]|^[\s\-–]*$/i
const CANAIS = ['disney', 'disney+', 'netflix', 'hbo', 'hbo max', 'max', 'sony', 'sony channel', 'amazon', 'prime video', 'amazon mgm studios', 'telemundo', 'globo', 'rede globo', 'sbt', 'record', 'band', 'warner', 'warner channel', 'paramount', 'paramount+', 'cartoon network', 'nickelodeon', 'discovery', 'fox', 'star+', 'apple tv+', 'crunchyroll', 'funimation', 'telecine', 'universal channel', 'tnt', 'dvd', 'vhs', 'blu-ray', 'cinema', 'tv paga', 'tv aberta', 'gloob', 'discovery kids', 'history', 'a&e', 'axn', 'fx']
const ESTUDIO = /(estudio|studio|sound|som\b|dubbing|dublagem|dub\b|voice|vox|mix|video|audio|group|media|filmes|producoes|digital|records|arts|art\b|post|lab|cine|marc|richers|delart|alamo|clone|unidub|gigavoxx|double|tecniart|herbert|vtv|vti|centauro|dublavideo|wan|drei|mastersound|marmac|alcateia|gramophone)/i

function classe(nome, obras) {
  const n = semAcento(nome)
  if (ROTULO.test(n)) return 'rotulo'
  if (CANAIS.some((c) => n === c || n.startsWith(`${c} `) || n.endsWith(` ${c}`))) return ESTUDIO.test(n) ? 'estudio' : 'canal'
  if (!ESTUDIO.test(n) && obras <= 1 && n.split(/\s+/).length >= 2) return 'suspeito'
  return 'estudio'
}

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const doc = (await db.collection('indices').doc('estudios').get()).data() || {}
  const linhas = JSON.parse(doc.dados || '[]') // [slug, nome, logo, local, fundação, encerrado, títulos, vozes]
  const porClasse = { rotulo: [], canal: [], suspeito: [], estudio: [] }
  for (const [slug, nome, logo, , , , titulos = 0, vozes = 0] of linhas) {
    const c = logo ? 'estudio' : classe(nome, titulos) // com logo: alguém cadastrou de verdade
    porClasse[c].push({ slug, nome, titulos, vozes })
  }
  const linha = (e) => `  - ${e.nome} (${e.titulos} ${e.titulos === 1 ? 'título' : 'títulos'}, ${e.vozes} vozes)`
  const resumo = [
    '## Estúdios falsos — medição (nada gravado)',
    `- Estúdios no índice: **${linhas.length}** (leituras: 1)`,
    `- Rótulo de versão (temporada, fase, trailer…): **${porClasse.rotulo.length}**`,
    `- Canal ou plataforma: **${porClasse.canal.length}**`,
    `- Suspeitos (cara de título, 1 obra, sem palavra de estúdio): **${porClasse.suspeito.length}**`,
    `- Estúdios: **${porClasse.estudio.length}**`,
    '', '### Rótulos', ...porClasse.rotulo.slice(0, 40).map(linha),
    '', '### Canais', ...porClasse.canal.slice(0, 40).map(linha),
    '', '### Suspeitos', ...porClasse.suspeito.slice(0, 80).map(linha),
  ].join('\n')
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  fs.writeFileSync('estudios-falsos.json', JSON.stringify(porClasse, null, 1))
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
