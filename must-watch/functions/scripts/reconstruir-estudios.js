/*
  Faz à mão o mesmo que a função reconstruirEstudiosSemanal faz todo domingo, com UMA leitura
  de dubladores/ (e uma de dublagens/, só com --gravar, para a cobertura): resumo de todos os estúdios (estudiosObras/{slug} + partes), índice da Busca
  (indices/dubladoresBusca), cobertura (indices/cobertura) e tamanhos (indices/saude).
  Rode quando quiser ver tudo atualizado na hora (ex.: depois de uma importação grande).

  Lê dubladores/ uma vez (1 leitura por dublador) e os ids dos resumos atuais (para apagar
  sobras). Grava 1 documento principal + N partes por estúdio (N pelo tamanho, ~400 KB cada)
  e os 3 documentos de índices.

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/reconstruir-estudios.js            (só mostra, não grava)
    node scripts/reconstruir-estudios.js --gravar
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { reconstruirEstudios, registrarSaude } = require('../vinculos.js')
const { gravarIndiceBusca, gravarCobertura } = require('../indices.js')

const PROJETO = 'filmtoday-1276'
const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`

async function main() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave da conta de serviço.')
    process.exit(1)
  }
  const gravar = process.argv.includes('--gravar')
  initializeApp({ credential: applicationDefault(), projectId: PROJETO })
  const db = getFirestore()

  const agora = Date.now()
  const dubladores = await db.collection('dubladores').get()
  const r = await reconstruirEstudios(db, { gravar, agora, dubladores })
  const partes = r.estudios.reduce((n, e) => n + e.partes, 0)
  console.log(`${r.dubladores} dubladores lidos → ${r.estudios.length} estúdios em ${partes} partes (${r.apagados} sobras para apagar)`)
  console.log('Maiores estúdios:')
  for (const e of r.estudios.slice(0, 5)) {
    console.log(`  ${e.slug}: ${kb(e.bytes)}, ${e.vinculos} vínculos → ${e.partes} ${e.partes === 1 ? 'parte' : 'partes'} (maior: ${kb(e.maiorParte)})`)
  }
  console.log('Maiores documentos de dublador (limite 1 MB):')
  for (const d of r.dubladoresMaiores.slice(0, 5)) console.log(`  ${d.nome || d.id}: ${kb(d.bytes)}, ${d.obras} vínculos`)
  const grandes = r.estudios.filter((e) => e.maiorParte > 800_000)
  if (grandes.length) console.warn(`ATENÇÃO: parte perto de 1 MB: ${grandes.map((e) => e.slug).join(', ')}`)

  if (!gravar) {
    console.log('Simulação: nada gravado. Use --gravar para gravar os resumos.')
    return
  }
  const indices = await gravarIndiceBusca(db, dubladores.docs, agora)
  const cobertura = await gravarCobertura(db, agora)
  await registrarSaude(db, r, agora, indices.buscaBytes + 64)
  console.log(`Índice da Busca: ${indices.busca} dubladores, ${kb(indices.buscaBytes)}. Cobertura: ${cobertura.obras} obras, ${cobertura.vinculos} vínculos.`)
  console.log(`Pronto: ${r.estudios.length} estúdios gravados, ${r.apagados} sobras apagadas${r.falhas ? `, ${r.falhas} falhas` : ''}.`)
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
