/*
 * Mede o custo da busca de personagens no aparelho (22/12/2026, travadas da Busca no celular): o tamanho das partes
 * de indices/personagens e quanto personagensDaBusca (utils/personagens.js) leva por busca. Leituras: 1 + as partes
 * pedidas (e as continuações delas). NADA é gravado.
 *   node --import ./tests/registrar.mjs scripts/medirBuscaPersonagens.mjs ma mauro goku naruto
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { juntarPartes, parteDaBusca, personagensDaBusca } from '@/utils/personagens'

const doFunctions = createRequire(path.join(process.cwd(), 'functions', 'package.json'))
const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
const { getFirestore } = doFunctions('firebase-admin/firestore')
initializeApp({ credential: applicationDefault() })
const db = getFirestore()
const ler = async (id) => (await db.collection('indices').doc(id).get()).data() || null
let leituras = 1
const principal = await ler('personagens')
const partes = new Map()
const linhas = []
for (const termo of process.argv.slice(2)) {
  const alvo = parteDaBusca(termo, Number(principal?.partes) || 0)
  if (!alvo) continue
  if (!partes.has(alvo.parte)) {
    const doc = await ler(`personagens-${alvo.parte}`)
    leituras++
    const extras = Math.min(20, Number(doc?.extras) || 0)
    const resto = []
    for (let k = 1; k <= extras; k++) { resto.push(await ler(`personagens-${alvo.parte}-${k}`)); leituras++ }
    const docs = [doc, ...resto]
    const bytes = docs.reduce((s, d) => s + (d?.itens?.length || 0) + (d?.obras?.length || 0) + (d?.vozes?.length || 0), 0)
    let t = performance.now()
    const junto = juntarPartes(docs)
    const tJuntar = performance.now() - t
    partes.set(alvo.parte, { junto, bytes, docs: docs.length, tJuntar, itens: JSON.parse(junto?.itens || '[]').length })
  }
  const p = partes.get(alvo.parte)
  const tempos = []
  let n = 0
  for (let i = 0; i < 3; i++) {
    const t = performance.now()
    n = personagensDaBusca(p.junto, termo).length
    tempos.push(performance.now() - t)
  }
  linhas.push(`| ${termo} | ${alvo.parte} | ${p.docs} | ${(p.bytes / 1e6).toFixed(2)} MB | ${p.itens} | ${Math.round(p.tJuntar)} | ${tempos.map((x) => Math.round(x)).join(' / ')} | ${n} |`)
}
const resumo = [
  `## Busca de personagens — custo por busca (leituras: ${leituras})`,
  '| busca | parte | docs | texto | personagens | juntar ms | buscar ms (3×) | achados |', '|---|---|---|---|---|---|---|---|',
  ...linhas,
  '', '(tempo de um servidor do GitHub; num celular, ~2 a 5× mais)',
].join('\n')
console.log(resumo)
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
