/*
 * Índices gerados no servidor pela reconstrução semanal (domingo) e pelo script:
 *   indices/dubladoresBusca  Busca e tela /dubladores, a partir de dubladores/ — a mesma leitura
 *                            da reconstrução dos estúdios, sem custo extra (antes: botão no admin);
 *                            o "Em memória" lê só os complementos de quem faleceu (pessoas/)
 *   indices/cobertura        números da base de dublagem, a partir de dublagens/ (1 leitura por
 *                            obra, uma vez por semana — antes, a cada clique no admin)
 * e a limpeza de vínculos soltos no índice reverso (encontrarOrfaos), com a mesma leitura.
 * A rotina que junta tudo fica em rotina.js.
 *
 * O formato do índice da Busca é o mesmo de src/utils/indiceBusca.js e a lista o mesmo de
 * listaDeDubladores (src/services/firebase/pessoas.js) — tests/indices-servidor.test.mjs
 * confere que os dois lados geram exatamente o mesmo resultado.
 */

/* ---------- lista resumida (igual a listaDeDubladores do app) ---------- */
// complementos (opcional): Map id → dados de pessoas/{id}, para marcar quem faleceu ("Em memória")
function listaDeDubladores(docs = [], complementos = null) {
  const lista = []
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const nome = String(dados.nome || '').trim()
    if (!nome) continue
    const entradas = dados.obras && typeof dados.obras === 'object' ? Object.values(dados.obras) : []
    const chaves = new Set()
    const titulos = []
    const estudios = new Set()
    let foto = dados.foto || null // a foto fica no documento; as obras antigas ainda a trazem
    for (const e of entradas) {
      if (!e?.chave || chaves.has(e.chave)) continue
      chaves.add(e.chave)
      if (e.titulo && titulos.length < 3) titulos.push(String(e.titulo).slice(0, 80))
      if (e.estudio && estudios.size < 3) estudios.add(String(e.estudio).slice(0, 60))
      if (!foto && e.dubladorFoto) foto = String(e.dubladorFoto)
    }
    const item = { id: d.id, nome: nome.slice(0, 120), foto, obras: chaves.size, titulos, estudios: [...estudios] }
    const falecido = marcaDeFalecimento(complementos?.get(d.id), dados)
    if (falecido) item.falecido = falecido
    // o apelido ("Conhecido como"): a Busca acha por ele (utils/indiceBusca.js, 7º item)
    const apelido = String(complementos?.get(d.id)?.apelido || '').trim()
    if (apelido) item.apelido = apelido
    lista.push(item)
  }
  return lista
}

/* ---------- índice compacto da Busca: o mesmo código do app (src/utils/indiceBusca.js) ---------- */
const { montarIndiceBusca, dividirIndiceBusca, idParteBusca, marcaDeFalecimento } = require('./gerado/dublagem.cjs')

/* ---------- cobertura da base (igual à antiga coberturaDublagemFirebase do app) ---------- */
// id de quem dubla numa lista: TMDB, id local ("mw-nome") ou derivado do nome
// o mesmo id local do app (utils/pessoaLocal.js), inclusive o de nome sem letra latina ("mw-u-…")
const { idLocalDe } = require('./gerado/dublagem.cjs')
const idValido = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
function chaveDoDublador(d) {
  if (idValido(d?.id)) return String(idValido(d.id))
  if (d?.local) return d.local
  return idLocalDe(d?.nome)
}

/*
 * A partir de dublagens/ (a fonte de verdade; tem a origem de todos os vínculos e a fonte
 * da obra): { obras, filmes, series, obrasWiki, vinculos, comEstudio, porOrigem, dubladores }
 */
function calcularCobertura(docsDublagens = []) {
  const r = { obras: 0, filmes: 0, series: 0, obrasWiki: 0, vinculos: 0, comEstudio: 0, porOrigem: { manual: 0, ficha: 0, sugestao: 0, wiki: 0, dublanet: 0, anilist: 0, sem: 0 } }
  const pessoas = new Set()
  for (const d of docsDublagens) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    let temVinculo = false
    for (const valor of Object.values(dados.atores || {})) {
      for (const x of Array.isArray(valor?.lista) ? valor.lista : []) {
        temVinculo = true
        r.vinculos++
        if (x?.estudio) r.comEstudio++
        r.porOrigem[x?.origem && r.porOrigem[x.origem] !== undefined ? x.origem : 'sem']++
        const id = chaveDoDublador(x)
        if (id) pessoas.add(id)
      }
    }
    if (!temVinculo) continue
    r.obras++
    if (/fandom\.com|wikia/i.test(String(dados.fonte?.url || ''))) r.obrasWiki++
    if (/dublanet\.com\.br/i.test(String(dados.fonte?.url || ''))) r.obrasDublanet = (r.obrasDublanet || 0) + 1
    if (String(dados.chave || d.id).startsWith('serie')) r.series++
    else r.filmes++
  }
  r.dubladores = pessoas.size
  return r
}

/* ---------- gravação (servidor) ---------- */
/*
 * Quem faleceu (e quem tem apelido), pelo complemento (pessoas/): só os que têm a situação "falecido", uma data de
 * falecimento ou um apelido — algumas centenas de leituras por semana, não a coleção inteira.
 * → Map id → dados (marcaDeFalecimento decide, com a situação "Meu" e o perfil antigo)
 */
async function complementosDeFalecidos(db) {
  const [porSituacao, porData, comApelido] = await Promise.all([
    db.collection('pessoas').where('situacao', '==', 'falecido').get(),
    db.collection('pessoas').where('falecimento', '>=', '').get(),
    // 28/12/2026: e quem tem apelido ("Conhecido como"), para a Busca achar por ele — poucos documentos
    db.collection('pessoas').where('apelido', '>=', '').get(),
  ])
  const mapa = new Map()
  for (const d of [...porSituacao.docs, ...porData.docs, ...comApelido.docs]) mapa.set(d.id, d.data())
  return mapa
}

// índice da Busca a partir dos dubladores já lidos (+ os complementos de quem faleceu)
async function gravarIndiceBusca(db, docsDubladores, agora = Date.now()) {
  // sem os falecidos (falha na consulta), o índice sai como antes: só sem o "Em memória" do complemento
  const complementos = await complementosDeFalecidos(db).catch(() => null)
  const lista = listaDeDubladores(docsDubladores, complementos)
  // divide sozinho ao passar de ~450 KB por parte (o app junta as partes)
  const { principal, extras, bytes, maiorParte } = dividirIndiceBusca(montarIndiceBusca(lista), agora)
  await Promise.all([
    db.collection('indices').doc(idParteBusca(0)).set(principal),
    ...extras.map((dados, i) => db.collection('indices').doc(idParteBusca(i + 1)).set(dados)),
  ])
  // buscaBytes: a maior parte (é ela que conta para o limite de 1 MB)
  return {
    busca: lista.length, buscaBytes: maiorParte, buscaTotal: bytes, buscaPartes: principal.partes,
    falecidos: lista.filter((d) => d.falecido).length,
  }
}

/* ---------- vínculos soltos no índice reverso ---------- */
/*
 * Entradas de dubladores/{id}.obras sem o vínculo correspondente em dublagens/{obra}
 * (sobras de exclusões/transferências antigas). Aparecem na página da pessoa e do estúdio,
 * mas não na do título. Compara pelo trio obra + ator + dublador.
 * Devolve { orfaos: [{ dubladorId, chaveIndice, chave, titulo, dublador }], revisar: [...], faltando, totalIndice }
 *   orfaos:   o dublador não está mais na obra → pode apagar
 *   revisar:  o dublador está na obra com outro ator → não apaga aqui (repararIndice.js cuida)
 *   faltando: o contrário (vínculo na obra sem entrada no índice); exemplosFaltando diz quais e
 *   ausentes traz cada um ({ chave, atorId, dubladorId, d }) para o reparo (repararIndice.js).
 */
function encontrarOrfaos(docsDubladores = [], docsDublagens = []) {
  const presentes = new Set()
  const naObra = new Map() // trio -> { chave, atorId, dubladorId, d }: para dizer (e reparar) os que faltam
  const obraDublador = new Set() // o dublador está na obra (com qualquer ator)
  for (const d of docsDublagens) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const chave = String(dados.chave || d.id)
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      // formato antigo: atores[atorId] = { id, nome, foto } (um só, sem lista)
      const lista = Array.isArray(valor?.lista) ? valor.lista : (valor?.nome ? [valor] : [])
      for (const x of lista) {
        const id = chaveDoDublador(x)
        if (id) {
          presentes.add(`${chave}|${atorId}|${id}`)
          naObra.set(`${chave}|${atorId}|${id}`, { chave, atorId: String(atorId), dubladorId: id, d: x })
          obraDublador.add(`${chave}|${id}`)
        }
      }
    }
  }
  const orfaos = []
  const revisar = []
  const noIndice = new Set()
  let totalIndice = 0
  for (const d of docsDubladores) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const obras = dados.obras && typeof dados.obras === 'object' ? dados.obras : {}
    for (const [chaveIndice, e] of Object.entries(obras)) {
      if (!e || typeof e !== 'object') continue
      totalIndice++
      const partes = chaveIndice.split('|')
      const chave = String(e.chave || partes[0])
      const atorId = String(e.atorId ?? partes[partes.length - 1])
      const trio = `${chave}|${atorId}|${d.id}`
      noIndice.add(trio)
      if (presentes.has(trio)) continue
      const item = {
        dubladorId: d.id, chaveIndice, chave, titulo: e.titulo || null, dublador: dados.nome || null,
        atorNome: e.atorNome || null, personagem: e.personagem || null, origem: e.origem || null,
      }
      // o dublador continua na obra, mas com outro ator (ator trocado/transferido): apagar tiraria
      // o título da página dele; fica para revisão (salvar a obra de novo no app corrige o índice)
      if (obraDublador.has(`${chave}|${d.id}`)) revisar.push(item)
      else orfaos.push(item)
    }
  }
  const ausentes = [...presentes].filter((trio) => !noIndice.has(trio)).map((t) => naObra.get(t))
  const exemplosFaltando = ausentes.slice(0, 5).map((a) => `${a.d?.nome || a.dubladorId} → ${a.chave} (ator ${a.atorId})`)
  return { orfaos, revisar, faltando: ausentes.length, exemplosFaltando, ausentes, totalIndice }
}

// cópia dos documentos sem as entradas soltas (para a reconstrução usar os dados já limpos)
function semOrfaos(docsDubladores, orfaos) {
  const porDublador = new Map()
  for (const o of orfaos) {
    if (!porDublador.has(o.dubladorId)) porDublador.set(o.dubladorId, new Set())
    porDublador.get(o.dubladorId).add(o.chaveIndice)
  }
  return docsDubladores.map((d) => {
    const fora = porDublador.get(d.id)
    if (!fora) return d
    const dados = d.data() || {}
    const obras = Object.fromEntries(Object.entries(dados.obras || {}).filter(([k]) => !fora.has(k)))
    return { id: d.id, data: () => ({ ...dados, obras }) }
  })
}

// apaga as entradas soltas (a função espelharVinculos tira os vínculos e os pares dos estúdios)
// partesDe(id): quantas partes o dublador tem (0 = não dividido; indiceDublador.js) — a entrada sai de onde mora
async function limparOrfaos(db, orfaos, partesDe = () => 0) {
  const { atualizacoesPorDocumento } = require('./indiceDublador')
  const { FieldPath, FieldValue } = require('firebase-admin/firestore')
  const porDublador = new Map()
  for (const o of orfaos) {
    if (!porDublador.has(o.dubladorId)) porDublador.set(o.dubladorId, [])
    porDublador.get(o.dubladorId).push(o.chaveIndice)
  }
  const escritor = db.bulkWriter()
  let falhas = 0
  for (const [id, chaves] of porDublador) {
    const docs = atualizacoesPorDocumento(db, id, chaves.map((c) => ({ chaveIndice: c })), partesDe(id), ({ chaveIndice: c }) => [new FieldPath('obras', c), FieldValue.delete()])
    for (const { ref, pares } of docs) escritor.update(ref, ...pares).catch(() => { falhas++ })
  }
  await escritor.close()
  return { dubladores: porDublador.size, falhas }
}

module.exports = {
  listaDeDubladores, montarIndiceBusca, chaveDoDublador, calcularCobertura,
  gravarIndiceBusca, encontrarOrfaos, semOrfaos, limparOrfaos,
}
