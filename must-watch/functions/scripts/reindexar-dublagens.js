/*
  Monta o índice atoresDublados/{atorId} a partir das dublagens já cadastradas.

  Rodar uma vez só, depois de publicar a versão com as abas na página do ator.
  Cadastros novos já gravam esse índice sozinhos.

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/reindexar-dublagens.js
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')

const PROJETO = 'filmtoday-1276'

// Aceita o formato atual ({ lista }) e o primeiro formato ({ id, nome, foto })
const listaDe = (valor) => {
  if (Array.isArray(valor?.lista)) return valor.lista.filter((d) => d?.nome)
  if (valor?.nome) return [{ id: valor.id || null, nome: valor.nome, foto: valor.foto || null, estudio: null, temporadas: [] }]
  return []
}

async function main() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave da conta de serviço.')
    process.exit(1)
  }
  initializeApp({ credential: applicationDefault(), projectId: PROJETO })
  const db = getFirestore()

  // Dados da obra (título, pôster...) vêm do índice dos dubladores
  const infoObra = new Map() // "chave|atorId" -> entrada do índice
  const dubladores = await db.collection('dubladores').get()
  dubladores.forEach((d) => {
    for (const [k, v] of Object.entries(d.data()?.obras || {})) infoObra.set(k, v)
  })

  const porAtor = new Map() // atorId -> { nome, obras: {} }
  const semInfo = []
  const dublagens = await db.collection('dublagens').get()
  dublagens.forEach((d) => {
    const chave = d.id
    for (const [atorId, valor] of Object.entries(d.data()?.atores || {})) {
      const lista = listaDe(valor)
      if (!lista.length) continue
      const info = infoObra.get(`${chave}|${atorId}`)
      if (!info) { semInfo.push(`${chave} / ator ${atorId}`); continue }
      const atual = porAtor.get(atorId) || { nome: info.atorNome || '', obras: {} }
      atual.obras[chave] = {
        chave,
        tipo: info.tipo,
        id: info.id,
        titulo: info.titulo,
        poster: info.poster || null,
        ano: info.ano || null,
        personagem: info.personagem || null,
        lista,
        atualizadoEm: Date.now(),
      }
      porAtor.set(atorId, atual)
    }
  })

  let batch = db.batch()
  let pendentes = 0
  for (const [atorId, dados] of porAtor) {
    batch.set(db.collection('atoresDublados').doc(atorId), { id: Number(atorId), nome: dados.nome, obras: dados.obras }, { merge: true })
    if (++pendentes === 400) { await batch.commit(); batch = db.batch(); pendentes = 0 }
  }
  if (pendentes) await batch.commit()

  console.log(`Pronto: ${porAtor.size} ator(es) indexado(s).`)
  if (semInfo.length) {
    console.log('\nSem dados da obra (só dubladores manuais). Salve de novo pelo app:')
    semInfo.forEach((s) => console.log('  -', s))
  }
}

main().catch((erro) => {
  console.error('Falhou:', erro.message)
  process.exit(1)
})
