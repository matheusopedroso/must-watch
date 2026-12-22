/*
 * MIGRA O ANO DA DUBLAGEM (22/12/2026, etapa 2 de docs/superpowers/specs/2026-12-18-ano-da-dublagem-design.md): grava
 * `anoDublagem` nas entradas do índice dos dubladores (dubladores/{id}.obras[obra|ator], ou a parte onde a entrada
 * mora) das obras com uma versão feita depois do lançamento. A mesma regra do app (versoesDublagem.js → anoDaDublagem).
 * Sem --gravar, só conta. Só grava a entrada que EXISTE e está sem o ano (ou com outro): nunca cria entrada pela metade.
 * Leituras: 1 (registro das partes) + 1 (indices/redublagens, sem --obra) + 1 por obra + 1 por documento de dublador.
 * Gravações: 1 por documento de dublador que muda. Os gatilhos (espelharVinculos/espelharPartesDoDublador) rodam, mas
 * não gravam nada: o campo não entra nos vínculos nem nos estúdios (tests/ano-da-dublagem.test.mjs).
 *   node scripts/migrarAnoDublagem.cjs [--obra filme:238,filme:105] [--gravar]
 * Workflow: .github/workflows/migrar-ano-dublagem.yml.
 */
const path = require('node:path')
const fs = require('node:fs')

const arg = (nome) => {
  const i = process.argv.indexOf(`--${nome}`)
  return i >= 0 ? process.argv[i + 1] || '' : null
}

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldPath } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { listaDe } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { lerRegistroDePartes } = require(path.join(__dirname, '..', 'functions', 'indiceDublador.js'))
  const gravar = process.argv.includes('--gravar')
  let leituras = 0

  const partesDe = await lerRegistroDePartes(db)
  leituras++
  // as obras: as pedidas (--obra) ou as com versão depois do lançamento (indices/redublagens)
  const pedidas = (arg('obra') || '').split(',').map((s) => s.trim()).filter(Boolean)
  const snapIndice = await db.collection('indices').doc('redublagens').get()
  leituras++
  const itens = JSON.parse(snapIndice.data()?.itens || '[]')
  const anoDe = new Map(itens.map(([curta, titulo, , ano]) => [`${curta[0] === 's' ? 'serie' : 'filme'}:${curta.slice(1)}`, { titulo, ano }]))
  const alvos = pedidas.length
    ? pedidas.filter((c) => anoDe.has(c)).map((c) => ({ chave: c, ...anoDe.get(c) }))
    : itens.filter(([, , , ano, versoes]) => ano && versoes.some(([, a]) => a && a > ano))
      .map(([curta, titulo, , ano]) => ({ chave: `${curta[0] === 's' ? 'serie' : 'filme'}:${curta.slice(1)}`, titulo, ano }))
  if (pedidas.length && alvos.length < pedidas.length) console.log(`Fora do índice das redublagens (ignoradas): ${pedidas.filter((c) => !anoDe.has(c)).join(', ')}`)
  if (!alvos.length) return console.log('Nenhuma obra para migrar.')

  // o que cada voz ganharia: { dubladorId, chaveIndice, ano }
  const docsObras = await db.getAll(...alvos.map((a) => db.collection('dublagens').doc(a.chave)))
  leituras += alvos.length
  const desejadas = []
  for (const [n, snap] of docsObras.entries()) {
    const dados = snap.exists ? snap.data() : {}
    const versoes = g.normalizarFicha(dados.ficha).versoes
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      for (const d of listaDe(valor)) {
        const ano = g.anoDaDublagem(d.versoes, versoes, alvos[n].ano)
        const dubladorId = d.id ? String(d.id) : d.local || g.idLocalDe(d.nome)
        if (ano && dubladorId) desejadas.push({ dubladorId, chaveIndice: `${alvos[n].chave}|${atorId}`, ano, obra: alvos[n].titulo })
      }
    }
  }

  // lê os documentos onde as entradas moram (o principal ou a parte) e fica só com o que existe e muda
  const caminhos = [...new Set(desejadas.map((x) => g.caminhoDaEntrada(x.dubladorId, x.chaveIndice, partesDe(x.dubladorId))))]
  const lidos = new Map()
  for (let i = 0; i < caminhos.length; i += 300) {
    const parte = caminhos.slice(i, i + 300)
    const snaps = await db.getAll(...parte.map((c) => db.doc(c)))
    leituras += parte.length
    snaps.forEach((s, j) => lidos.set(parte[j], s.exists ? s.data() : null))
  }
  let semEntrada = 0
  let jaTinham = 0
  const porDoc = new Map()
  for (const x of desejadas) {
    const caminho = g.caminhoDaEntrada(x.dubladorId, x.chaveIndice, partesDe(x.dubladorId))
    const entrada = lidos.get(caminho)?.obras?.[x.chaveIndice]
    if (!entrada || typeof entrada !== 'object') { semEntrada++; continue }
    if (String(entrada.anoDublagem || '') === x.ano) { jaTinham++; continue }
    if (!porDoc.has(caminho)) porDoc.set(caminho, [])
    porDoc.get(caminho).push(x)
  }
  const mudam = [...porDoc.values()].reduce((s, l) => s + l.length, 0)

  let falhas = 0
  if (gravar && porDoc.size) {
    const escritor = db.bulkWriter()
    for (const [caminho, lista] of porDoc) {
      escritor.update(db.doc(caminho), ...lista.flatMap((x) => [new FieldPath('obras', x.chaveIndice, 'anoDublagem'), x.ano])).catch(() => { falhas++ })
    }
    await escritor.close()
  }
  const exemplos = [...porDoc.entries()].slice(0, 8).map(([c, l]) => `- ${c}: ${l.map((x) => `${x.obra} → ${x.ano}`).join(', ')}`)
  const resumo = [
    `## O ano da dublagem — ${gravar ? 'MIGRAÇÃO (gravado)' : 'simulação (nada gravado)'}`,
    `- Obras: **${alvos.length}** · entradas que ganhariam o ano: **${desejadas.length}**`,
    `- Mudam: **${mudam}** em **${porDoc.size}** documentos · já tinham: ${jaTinham} · sem entrada no índice (não mexe): ${semEntrada}`,
    `- Leituras: ${leituras} · gravações: ${gravar ? porDoc.size - falhas : 0}${falhas ? ` · **falhas: ${falhas}**` : ''}`,
    '', '### Exemplos', ...exemplos,
  ].join('\n')
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  if (falhas) process.exit(1)
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
