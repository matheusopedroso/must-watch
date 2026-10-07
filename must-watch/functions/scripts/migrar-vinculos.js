/*
  Cria a coleção vinculos/ a partir dos dubladores já cadastrados (rodar UMA vez,
  depois de publicar a função espelharVinculos — daí em diante ela mantém tudo).

  Lê dubladores/ uma vez (1 leitura por dublador) e grava 1 documento por vínculo.
  Pode rodar de novo sem duplicar (ids fixos); com --limpar, apaga também vínculos
  que não existem mais no índice (lê vinculos/ inteira).

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/migrar-vinculos.js            (só conta, não grava)
    node scripts/migrar-vinculos.js --gravar
    node scripts/migrar-vinculos.js --gravar --limpar
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { vinculosDoDublador, aplicarMudancas } = require('../vinculos.js')

const PROJETO = 'filmtoday-1276'

async function main() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave da conta de serviço.')
    process.exit(1)
  }
  const gravar = process.argv.includes('--gravar')
  const limpar = process.argv.includes('--limpar')
  initializeApp({ credential: applicationDefault(), projectId: PROJETO })
  const db = getFirestore()

  const dubladores = await db.collection('dubladores').get()
  const todos = []
  for (const d of dubladores.docs) todos.push(...vinculosDoDublador(d.id, d.data()))
  console.log(`${dubladores.size} dubladores lidos → ${todos.length} vínculos`)

  let apagar = []
  if (limpar) {
    const validos = new Set(todos.map((v) => v.id))
    const atuais = await db.collection('vinculos').select().get()
    apagar = atuais.docs.map((d) => d.id).filter((id) => !validos.has(id))
    console.log(`${atuais.size} vínculos existentes, ${apagar.length} sobrando para apagar`)
  }

  if (!gravar) {
    console.log('Simulação: nada gravado. Use --gravar para criar os vínculos.')
    return
  }
  const r = await aplicarMudancas(db, { gravar: todos, apagar })
  console.log(`Pronto: ${r.gravados} gravados, ${r.apagados} apagados.`)
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
