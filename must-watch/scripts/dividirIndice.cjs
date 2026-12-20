/*
 * Dividir o índice de UM dublador em partes (passo 3: functions/dividirIndice.js; plano
 * claude/plano-indice-dublador-em-partes.md), pelo GitHub Actions (.github/workflows/dividir-indice.yml).
 * Sem --gravar só mostra o plano (1 leitura). Rodar DEPOIS de publicar as functions: o gatilho das partes
 * (espelharPartesDoDublador) tem de existir quando o lote for gravado.
 *   node scripts/dividirIndice.cjs --id 1996790 [--gravar]
 *   node scripts/dividirIndice.cjs --nome "Alexandre Moreno" [--gravar]   (acha o id pelo nome: 1 leitura por homônimo)
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS.
 */
const path = require('node:path')

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  const arg = (nome) => (process.argv.includes(nome) ? String(process.argv[process.argv.indexOf(nome) + 1] || '').trim() : '')
  let id = arg('--id')
  const nome = arg('--nome')
  const gravar = process.argv.includes('--gravar')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  if (!id && nome) {
    // pelo nome exato do cadastro; com homônimos, lista e para (escolha pelo id)
    const achados = (await db.collection('dubladores').where('nome', '==', nome).select('nome').get()).docs.map((d) => d.id)
    if (achados.length !== 1) throw new Error(achados.length ? `"${nome}" tem ${achados.length} cadastros: ${achados.join(', ')} — rode com --id` : `Nenhum dublador com o nome "${nome}"`)
    id = achados[0]
    console.log(`${nome} → id ${id}`)
  }
  if (!/^(\d+|mw-[a-z0-9-]+)$/.test(String(id || ''))) throw new Error('Informe --id <id do dublador> ou --nome "Nome do dublador"')
  const { dividirIndice } = require(path.join(__dirname, '..', 'functions', 'dividirIndice.js'))

  // o gatilho das partes publicado? (sem ele os estúdios não recebem as obras divididas)
  if (gravar) {
    const { execSync } = require('node:child_process')
    const lista = execSync('gcloud functions list --project filmtoday-1276 --regions southamerica-east1 --format="value(name)"', { encoding: 'utf8' })
    if (!/espelharPartesDoDublador/i.test(lista)) throw new Error('O gatilho espelharPartesDoDublador ainda não está publicado: publique as functions antes. Nada gravado.')
  }

  const r = await dividirIndice(db, id, { gravar, FieldValue })
  const kb = (b) => `${Math.round(b / 1024)} KB`
  if (!r.ok) {
    console.log(`${r.nome || id}: não dividido — ${r.motivo}`)
    process.exitCode = 1
    return
  }
  console.log(`${r.nome} (${id}): ${r.total} entradas, ${kb(r.originalBytes)} → ${r.n} partes`)
  r.entradasPorParte.forEach((n, i) => console.log(`  parte ${i}: ${n} entradas, ${kb(r.partesBytes[i])}`))
  console.log(`  principal: ${kb(r.principalBytes)}`)
  console.log(r.gravado
    ? `Gravado: ${r.n + 2} gravações num lote. Confira o Diagnóstico com funcao=espelharpartesdodublador e a página do dublador.`
    : 'Só o plano (nada gravado). Para gravar, rode de novo com "gravar" marcado.')
}

principal().catch((erro) => { console.error(erro.message || erro); process.exitCode = 1 })
