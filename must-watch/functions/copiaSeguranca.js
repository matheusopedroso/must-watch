/*
 * Cópia de segurança do cadastro de dublagem, só para o admin. Gerada pela rotina de domingo
 * (rotina.js) com os documentos de dublagens/ e dubladores/ que ela JÁ leu; lê a mais só
 * pessoas/ e estudios/ (o que foi cadastrado à mão: biografias, fotos, datas, estúdios).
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
const porId = (docs = []) => Object.fromEntries(docs.map((d) => [d.id, dadosDe(d)]))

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

/* { dublagens, dubladores, pessoas, estudios } (documentos) → { json, csv, resumo } */
function montarCopia(docs = {}, agora = Date.now()) {
  const colecoes = {
    dublagens: porId(docs.dublagens),
    dubladores: porId(docs.dubladores),
    pessoas: porId(docs.pessoas),
    estudios: porId(docs.estudios),
  }
  const linhas = linhasDosVinculos(docs.dubladores)
  const csv = `\uFEFF${[COLUNAS, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`
  const resumo = {
    dublagens: Object.keys(colecoes.dublagens).length,
    dubladores: Object.keys(colecoes.dubladores).length,
    pessoas: Object.keys(colecoes.pessoas).length,
    estudios: Object.keys(colecoes.estudios).length,
    vinculos: linhas.length,
  }
  return { json: JSON.stringify({ versao: 1, geradoEm: agora, resumo, colecoes }), csv, resumo }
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
 * Grava a cópia no Storage. jaLidos: { dublagens, dubladores } (documentos que quem chama já leu);
 * o que faltar é lido aqui. → { arquivo, resumo, bytes, leituras }
 */
async function gravarCopiaSeguranca(db, jaLidos = {}, agora = Date.now()) {
  const { getStorage } = require('firebase-admin/storage')
  const lidos = await Promise.all(COLECOES.map(async (nome) => jaLidos[nome] || (await db.collection(nome).get()).docs))
  const leituras = COLECOES.reduce((total, nome, i) => total + (jaLidos[nome] ? 0 : lidos[i].length), 0)
  const [dublagens, dubladores, pessoas, estudios] = lidos
  const { json, csv, resumo } = montarCopia({ dublagens, dubladores, pessoas, estudios }, agora)

  const bucket = getStorage().bucket()
  const data = dataDoArquivo(agora)
  const metadados = Object.fromEntries(Object.entries(resumo).map(([k, v]) => [k, String(v)]))
  await Promise.all([
    // "attachment": o link baixa o arquivo com nome, em vez de abrir 40 MB de texto numa aba
    bucket.file(`${PASTA}/${data}.json`).save(json, { gzip: true, resumable: false, contentType: 'application/json; charset=utf-8', metadata: { contentDisposition: `attachment; filename="must-watch-${data}.json"`, metadata: metadados } }),
    bucket.file(`${PASTA}/${data}.csv`).save(csv, { gzip: true, resumable: false, contentType: 'text/csv; charset=utf-8', metadata: { contentDisposition: `attachment; filename="must-watch-vinculos-${data}.csv"`, metadata: metadados } }),
  ])
  // só as últimas semanas
  const [arquivos] = await bucket.getFiles({ prefix: `${PASTA}/` })
  const apagar = arquivosParaApagar(arquivos.map((f) => f.name))
  await Promise.all(arquivos.filter((f) => apagar.includes(f.name)).map((f) => f.delete().catch(() => null)))
  return { arquivo: `${PASTA}/${data}`, resumo, bytes: Buffer.byteLength(json) + Buffer.byteLength(csv), leituras, apagados: apagar.length }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  // admin: gerar agora (sem esperar o domingo); lê as quatro coleções inteiras
  exports.copiaSegurancaAgora = onCall({ ...REGION_OPTIONS, timeoutSeconds: 300, memory: '1GiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const r = await gravarCopiaSeguranca(db)
    return { arquivo: r.arquivo, resumo: r.resumo, bytes: r.bytes, leituras: r.leituras }
  })
}

module.exports = { registrar, montarCopia, linhasDosVinculos, arquivosParaApagar, dataDoArquivo, gravarCopiaSeguranca, PASTA }
