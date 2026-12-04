/*
  Organiza os dubladores SEM página no TMDB que já estão cadastrados:
    - dá a cada um o id do próprio app ("mw-nome"), igual ao que o app gera;
    - cria o índice dubladores/mw-nome, para ele ter página com as obras.

  Pode rodar quantas vezes quiser: só completa o que falta, não duplica nada.
  Cadastros e importações novos já fazem isso sozinhos.

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/organizar-dubladores-sem-tmdb.js
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')

const PROJETO = 'filmtoday-1276'

// mesmo cálculo do app (src/utils/pessoaLocal.js)
const slugPessoa = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)
const idLocalDe = (nome) => (slugPessoa(nome) ? `mw-${slugPessoa(nome)}` : null)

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
  // este script grava as obras no documento principal: com algum índice dividido em partes (dez/2026,
  // claude/plano-indice-dublador-em-partes.md), ele gravaria no lugar errado. Recusa.
  const registro = await db.collection('indices').doc('partesDosDubladores').get()
  if (Object.keys(registro.data()?.dubladores || {}).length) {
    console.error('Há dubladores com o índice dividido em partes: este script não sabe gravar nas partes. Nada foi feito.')
    process.exit(1)
  }

  const gravacoes = new Map() // caminho -> { ref, valor }
  const juntar = (ref, valor) => {
    const atual = gravacoes.get(ref.path)
    if (!atual) { gravacoes.set(ref.path, { ref, valor }); return }
    for (const [k, v] of Object.entries(valor)) {
      atual.valor[k] = v && typeof v === 'object' && !Array.isArray(v) && atual.valor[k] && typeof atual.valor[k] === 'object'
        ? { ...atual.valor[k], ...v }
        : v
    }
  }

  const cacheAtores = new Map()
  const atorDublado = async (atorId) => {
    if (!cacheAtores.has(atorId)) {
      const snap = await db.collection('atoresDublados').doc(String(atorId)).get()
      cacheAtores.set(atorId, snap.exists ? snap.data() : null)
    }
    return cacheAtores.get(atorId)
  }

  let pessoas = new Set()
  let entradas = 0
  let semDadosDaObra = 0
  const dublagens = await db.collection('dublagens').get()
  for (const docObra of dublagens.docs) {
    const chave = docObra.id
    const atores = docObra.data()?.atores || {}
    for (const [atorId, valor] of Object.entries(atores)) {
      const lista = listaDe(valor)
      if (!lista.some((d) => !d.id)) continue

      // lista com o id local em quem não tem TMDB
      const novaLista = lista.map((d) => (d.id ? d : { ...d, local: d.local || idLocalDe(d.nome) }))
      juntar(docObra.ref, { atores: { [atorId]: { lista: novaLista } } })

      // o índice do ator também guarda a lista
      const ator = await atorDublado(atorId)
      const infoObra = ator?.obras?.[chave]
      if (infoObra) {
        juntar(db.collection('atoresDublados').doc(String(atorId)), { obras: { [chave]: { lista: novaLista } } })
      }

      // índice do dublador sem TMDB (página dele)
      for (const d of novaLista) {
        if (d.id || !d.local) continue
        if (!infoObra) { semDadosDaObra++; continue }
        pessoas.add(d.local)
        entradas++
        juntar(db.collection('dubladores').doc(d.local), {
          id: d.local,
          nome: d.nome,
          obras: {
            [`${chave}|${atorId}`]: {
              chave,
              tipo: infoObra.tipo || (chave.startsWith('serie:') ? 'serie' : 'filme'),
              id: infoObra.id || Number(chave.split(':')[1]) || null,
              titulo: infoObra.titulo || '',
              poster: infoObra.poster || null,
              ano: infoObra.ano || null,
              atorId: Number(atorId),
              atorNome: ator?.nome || '',
              atorFoto: null,
              personagem: infoObra.personagem || null,
              estudio: d.estudio || null,
              temporadas: d.temporadas || [],
              atualizadoEm: Date.now(),
            },
          },
        })
      }
    }
  }

  const lista = [...gravacoes.values()]
  for (let i = 0; i < lista.length; i += 400) {
    const batch = db.batch()
    for (const { ref, valor } of lista.slice(i, i + 400)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }

  console.log(`Pronto: ${pessoas.size} dublador(es) sem TMDB organizados, ${entradas} dublagem(ns) ligadas às páginas.`)
  if (semDadosDaObra) {
    console.log(`${semDadosDaObra} dublagem(ns) sem os dados da obra no índice: abra o título no app e salve de novo.`)
  }
}

main().catch((erro) => {
  console.error('Falhou:', erro.message)
  process.exit(1)
})
