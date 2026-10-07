/*
  Reconstrói o resumo de TODOS os estúdios (estudiosObras/{slug} + partes) a partir dos
  dubladores. Rodar uma vez ao publicar o resumo automático; depois a função espelharVinculos
  mantém tudo a cada gravação e a reconstruirEstudiosSemanal refaz do zero todo domingo.
  Rode à mão só se quiser ver os tamanhos ou corrigir algo na hora.

  Lê dubladores/ uma vez (1 leitura por dublador) e os ids dos resumos atuais (para apagar
  sobras). Grava 1 documento principal + N partes por estúdio (N pelo tamanho, ~400 KB cada)
  e o relatório de tamanhos (indices/saude, visto em Admin → Auditoria).

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/reconstruir-estudios.js            (só mostra, não grava)
    node scripts/reconstruir-estudios.js --gravar
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { reconstruirEstudios, registrarSaude } = require('../vinculos.js')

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

  const r = await reconstruirEstudios(db, { gravar })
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
  await registrarSaude(db, r)
  console.log(`Pronto: ${r.estudios.length} estúdios gravados, ${r.apagados} sobras apagadas${r.falhas ? `, ${r.falhas} falhas` : ''}.`)
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
