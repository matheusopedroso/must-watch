/*
 * Os nomes de dublador que parecem errados (21/12/2026): número, vírgula sobrando, parêntese, caractere quebrado…
 * Lê só o índice da Busca (indices/dubladoresBusca e as partes: 1 a 3 leituras) e lista com o motivo
 * (utils/nomeDePessoa.js → motivoDoNomeSuspeito, o mesmo do filtro "Suspeitos" do admin). Não grava nada.
 *   node scripts/conferirNomes.cjs   (workflow "Conferir nomes")
 */
const fs = require('node:fs')
const path = require('node:path')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))

  const principalDoc = (await db.doc('indices/dubladoresBusca').get()).data() || {}
  const docs = [principalDoc]
  for (let n = 1; n < (Number(principalDoc.partes) || 1); n++) docs.push((await db.doc(`indices/dubladoresBusca-${n}`).get()).data() || {})
  const pessoas = docs.flatMap((d) => Object.entries(JSON.parse(d.dados || '{}')).map(([id, item]) => ({ id, nome: item[0], obras: Number(item[2]) || 0 })))

  const suspeitos = pessoas.map((p) => ({ ...p, motivo: g.motivoDoNomeSuspeito(p.nome), limpo: g.limparNomeDePessoa(p.nome) }))
    .filter((p) => p.motivo)
    .sort((a, b) => a.motivo.localeCompare(b.motivo) || b.obras - a.obras)
  const porMotivo = suspeitos.reduce((m, p) => ({ ...m, [p.motivo]: (m[p.motivo] || 0) + 1 }), {})
  const linhas = [
    `## Nomes que parecem errados: ${suspeitos.length} de ${pessoas.length} dubladores`, '',
    ...Object.entries(porMotivo).map(([m, n]) => `- **${m}**: ${n}`), '',
    '| Motivo | Nome | Limpo seria | Títulos | Página |', '|---|---|---|---:|---|',
    ...suspeitos.map((p) => `| ${p.motivo} | \`${p.nome}\` | ${p.limpo !== p.nome ? `\`${p.limpo}\`` : '—'} | ${p.obras} | https://mustwatch.com.br/ator/${p.id} |`),
  ]
  console.log(linhas.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${linhas.join('\n')}\n`)
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
