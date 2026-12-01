/*
 * Cópia de segurança do cadastro de dublagem, só para o admin. Função própria, todo domingo às
 * 3h30 (copiaSegurancaSemanal) — ANTES da rotina das 4h, então guarda o banco como estava antes de
 * qualquer reparo. Antes era o último passo da rotina: a rotina cresceu, passava do tempo ou da
 * memória antes de chegar nele, e nenhuma cópia era gravada (sem nem registrar o erro).
 * Lê as quatro coleções (alguns milhares de leituras por semana) e escreve o JSON em pedaços
 * direto no Storage (sem montar um texto de dezenas de MB na memória).
 * O resultado de cada tentativa fica em indices/copiaSeguranca ({ em, ok, arquivo, resumo, bytes,
 * erro }): a tela do admin mostra a última, sem precisar abrir os logs.
 *
 *   backups/dublagem/AAAA-MM-DD.json   tudo, para restaurar: { versao, geradoEm, colecoes: { dublagens, dubladores, pessoas, estudios } }
 *                                      (cada coleção: { [id do documento]: dados })
 *   backups/dublagem/AAAA-MM-DD.csv    os vínculos numa linha cada (obra, ator, personagem, dublador, estúdio),
 *                                      para abrir no Excel (separado por ";", com BOM)
 * Os dois vão comprimidos (gzip) no Storage; o navegador descompacta ao baixar. Ficam as 8 últimas
 * semanas. Só o admin lê (storage.rules → backups/). atoresDublados/ fica de fora: é refeito a
 * partir de dublagens/.
 */
const PASTA = 'backups/dublagem'
const MANTER = 8 // semanas
const COLECOES = ['dublagens', 'dubladores', 'pessoas', 'estudios']
const COLUNAS = ['obra', 'tipo', 'titulo', 'ano', 'ator_id', 'ator', 'personagem', 'dublador_id', 'dublador', 'estudio', 'origem']

const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}

/* "AAAA-MM-DD" no horário de São Paulo (a rotina roda às 4h) */
function dataDoArquivo(agora = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(agora))
}

// célula do CSV: entre aspas quando tem ; " ou quebra de linha
const celula = (v) => {
  const t = v === null || v === undefined ? '' : String(v)
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/* os vínculos (um por dublador × ator × obra) a partir do índice dos dubladores */
function linhasDosVinculos(docsDubladores = []) {
  const linhas = []
  for (const d of docsDubladores) {
    const dados = dadosDe(d)
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      if (!e?.chave) continue
      const estudios = Array.isArray(e.estudios) && e.estudios.length ? e.estudios.join(' / ') : e.estudio
      linhas.push([e.chave, e.tipo, e.titulo, e.ano, e.atorId, e.atorNome, e.personagem, d.id, dados.nome, estudios, e.origem])
    }
  }
  return linhas.sort((a, b) => String(a[2] || '').localeCompare(String(b[2] || ''), 'pt-BR') || String(a[5] || '').localeCompare(String(b[5] || ''), 'pt-BR'))
}

/* o CSV e o resumo (o resumo vai no começo do JSON e nos metadados dos arquivos) */
function csvEResumo(docs = {}) {
  const linhas = linhasDosVinculos(docs.dubladores)
  const csv = `\uFEFF${[COLUNAS, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`
  const resumo = Object.fromEntries(COLECOES.map((c) => [c, new Set((docs[c] || []).map((d) => d.id)).size]))
  resumo.vinculos = linhas.length
  return { csv, resumo }
}

/*
 * O JSON em pedaços (um por documento), para escrever direto no arquivo:
 *   { versao, geradoEm, resumo, colecoes: { dublagens: { id: dados }, … } }
 */
function* pedacosDoJson(docs = {}, resumo = {}, agora = Date.now()) {
  yield `{"versao":1,"geradoEm":${JSON.stringify(agora)},"resumo":${JSON.stringify(resumo)},"colecoes":{`
  for (const [i, nome] of COLECOES.entries()) {
    yield `${i ? ',' : ''}${JSON.stringify(nome)}:{`
    const vistos = new Set()
    for (const d of docs[nome] || []) {
      if (vistos.has(d.id)) continue // o mesmo id duas vezes (não acontece numa coleção): fica o primeiro
      vistos.add(d.id)
      yield `${vistos.size > 1 ? ',' : ''}${JSON.stringify(String(d.id))}:${JSON.stringify(dadosDe(d))}`
    }
    yield '}'
  }
  yield '}}'
}

/* { dublagens, dubladores, pessoas, estudios } (documentos) → { json, csv, resumo } (testes; a gravação escreve em pedaços) */
function montarCopia(docs = {}, agora = Date.now()) {
  const { csv, resumo } = csvEResumo(docs)
  return { json: [...pedacosDoJson(docs, resumo, agora)].join(''), csv, resumo }
}

/* escreve os pedaços num arquivo do Storage (gzip), respeitando a vez do stream → bytes antes de comprimir */
async function escreverEmPedacos(arquivo, pedacos, opcoes) {
  const { once } = require('node:events')
  const saida = arquivo.createWriteStream(opcoes)
  const fim = new Promise((resolve, reject) => { saida.on('finish', resolve); saida.on('error', reject) })
  let bytes = 0
  let lote = ''
  for (const p of pedacos) {
    lote += p
    if (lote.length < 1 << 20) continue // ~1 MB por escrita
    bytes += Buffer.byteLength(lote)
    if (!saida.write(lote)) await once(saida, 'drain')
    lote = ''
  }
  bytes += Buffer.byteLength(lote)
  saida.end(lote)
  await fim
  return bytes
}

/* os arquivos antigos a apagar: fica a data das MANTER cópias mais novas */
function arquivosParaApagar(nomes = [], manter = MANTER) {
  const datas = [...new Set(nomes.map((n) => (String(n).match(/(\d{4}-\d{2}-\d{2})\.(json|csv)$/) || [])[1]).filter(Boolean))].sort().reverse()
  const ficam = new Set(datas.slice(0, manter))
  return nomes.filter((n) => {
    const data = (String(n).match(/(\d{4}-\d{2}-\d{2})\.(json|csv)$/) || [])[1]
    return data && !ficam.has(data)
  })
}

/*
 * Grava a cópia no Storage. jaLidos: documentos que quem chama já leu (opcional); o que faltar é
 * lido aqui. → { arquivo, resumo, bytes, leituras, apagados }
 */
async function gravarCopiaSeguranca(db, jaLidos = {}, agora = Date.now()) {
  const { getStorage } = require('firebase-admin/storage')
  const lidos = await Promise.all(COLECOES.map(async (nome) => jaLidos[nome] || (await db.collection(nome).get()).docs))
  // o índice do dublador em partes vai inteiro na cópia (as obras das partes juntas; "partes" fica no
  // documento: quem restaurar sabe que ele era dividido — indiceDublador.js)
  const iDub = COLECOES.indexOf('dubladores')
  if (iDub >= 0) lidos[iDub] = await require('./indiceDublador').comPartes(db, lidos[iDub])
  const leituras = COLECOES.reduce((total, nome, i) => total + (jaLidos[nome] ? 0 : lidos[i].length), 0)
  const docs = Object.fromEntries(COLECOES.map((nome, i) => [nome, lidos[i]]))
  const { csv, resumo } = csvEResumo(docs)

  const bucket = getStorage().bucket()
  const data = dataDoArquivo(agora)
  const metadados = Object.fromEntries(Object.entries(resumo).map(([k, v]) => [k, String(v)]))
  // "attachment": o link baixa o arquivo com nome, em vez de abrir dezenas de MB de texto numa aba
  const bytesJson = await escreverEmPedacos(bucket.file(`${PASTA}/${data}.json`), pedacosDoJson(docs, resumo, agora), {
    gzip: true, resumable: false, contentType: 'application/json; charset=utf-8',
    metadata: { contentDisposition: `attachment; filename="must-watch-${data}.json"`, metadata: metadados },
  })
  await bucket.file(`${PASTA}/${data}.csv`).save(csv, { gzip: true, resumable: false, contentType: 'text/csv; charset=utf-8', metadata: { contentDisposition: `attachment; filename="must-watch-vinculos-${data}.csv"`, metadata: metadados } })
  // só as últimas semanas
  const [arquivos] = await bucket.getFiles({ prefix: `${PASTA}/` })
  const apagar = arquivosParaApagar(arquivos.map((f) => f.name))
  await Promise.all(arquivos.filter((f) => apagar.includes(f.name)).map((f) => f.delete().catch(() => null)))
  return { arquivo: `${PASTA}/${data}`, resumo, bytes: bytesJson + Buffer.byteLength(csv), leituras, apagados: apagar.length }
}

/* o que fica em indices/copiaSeguranca depois de cada tentativa */
function registroDaTentativa(r, erro, agora = Date.now(), origem = 'domingo') {
  return erro
    ? { em: agora, ok: false, origem, erro: String(erro?.message || erro).slice(0, 500) }
    : { em: agora, ok: true, origem, arquivo: r.arquivo, resumo: r.resumo, bytes: r.bytes, leituras: r.leituras }
}

/* grava a cópia e anota o resultado (a anotação falhar não muda o resultado) */
async function copiarEAnotar(db, origem, logger = console) {
  const agora = Date.now()
  let r = null
  let erro = null
  try {
    r = await gravarCopiaSeguranca(db, {}, agora)
    logger.info(`cópia de segurança: ${r.arquivo} (${Math.round(r.bytes / 1024)} KB antes de comprimir; ${r.resumo.vinculos} vínculos; ${r.leituras} leituras)`)
  } catch (e) {
    erro = e
    logger.error(`cópia de segurança falhou: ${e?.stack || e}`)
  }
  await db.collection('indices').doc('copiaSeguranca').set(registroDaTentativa(r, erro, agora, origem))
    .catch((e) => logger.warn(`não deu para anotar a cópia: ${e.message}`))
  if (erro) throw erro
  return r
}

const OPCOES = { timeoutSeconds: 540, memory: '2GiB' }

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { logger } = require('firebase-functions')

  // todo domingo, ANTES da rotina das 4h (vinculos.js → reconstruirEstudiosSemanal)
  exports.copiaSegurancaSemanal = onSchedule({ ...REGION_OPTIONS, ...OPCOES, schedule: 'every sunday 03:30', timeZone: 'America/Sao_Paulo' }, async () => {
    await copiarEAnotar(db, 'domingo', logger)
  })

  // admin: gerar agora (sem esperar o domingo); lê as quatro coleções inteiras
  exports.copiaSegurancaAgora = onCall({ ...REGION_OPTIONS, ...OPCOES }, async (request) => {
    adminRequired(request)
    try {
      const r = await copiarEAnotar(db, 'manual', logger)
      return { arquivo: r.arquivo, resumo: r.resumo, bytes: r.bytes, leituras: r.leituras }
    } catch (erro) {
      throw new HttpsError('internal', `A cópia falhou: ${erro?.message || erro}`)
    }
  })
}

module.exports = { registrar, montarCopia, pedacosDoJson, linhasDosVinculos, arquivosParaApagar, dataDoArquivo, gravarCopiaSeguranca, registroDaTentativa, PASTA }
