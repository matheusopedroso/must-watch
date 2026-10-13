/*
 * Quem dirigiu e quem traduziu cada dublagem, ao contrário: da ficha das obras
 * (dublagens/{obra}.ficha.versoes) para as pessoas. A página da pessoa mostra "Direção de
 * dublagem" e "Tradução" a partir daqui, com 1 ou 2 leituras por aparelho por dia.
 * Montado pela rotina semanal (rotina.js) com os documentos de dublagens/ e dubladores/ que
 * ela JÁ leu: nenhuma leitura a mais; 1 gravação por parte, por semana.
 *
 *   indices/creditosFicha     → { versao: 1, atualizadoEm, partes: N, nomes: JSON, obras: JSON }
 *   indices/creditosFicha-1…  → { versao: 1, atualizadoEm, nomes: JSON, obras: JSON }   (só se N > 1)
 *     nomes   = { "orlando viggiani": [["f9479", "d", "Megassom", "1995"], …], … }
 *               (nome normalizado → [obra curta, 'd' direção | 't' tradução, estúdio, ano])
 *     obras   = { "f9479": ["O Estranho Mundo de Jack", "/poster.jpg", "1993"], … }  (só as da parte)
 *
 * A pessoa fica na parte hash(nome) % N, igual a src/utils/creditosFicha.js. Os nomes são os
 * da ficha (texto), sem id: a página casa pelo nome normalizado, do mesmo jeito dos dois lados.
 */
const { chaveCurta, hashTexto } = require('./vozes')

const ALVO_BYTES = 800_000
const FUNCOES = { direcao: 'd', traducao: 't' }

/* "Orlando Viggiani" / "ORLANDO  VIGGIÁNI" → "orlando viggiani" (o mesmo de src/utils/creditosFicha.js) */
const chaveDeNome = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/*
 * Os nomes de um campo da ficha, como a wiki escreve: "Hermes Baroli / Nestor Chiesse /
 * (6ª Temporada) / Guilherme Marques", "Sérgio Cantú, Luiz Tavares" (o mesmo de src/utils/creditosFicha.js)
 */
function nomesDaFicha(valor) {
  const vistos = new Set()
  return String(valor || '')
    .split(/\s+\/\s+|\s*\/\s*(?=\()/)
    .flatMap((p) => (/^\s*\(.*\)\s*$/.test(p) ? [] : p.split(/,(?![^(]*\))/)))
    .map((p) => p.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((n) => n.length > 1 && !vistos.has(chaveDeNome(n)) && vistos.add(chaveDeNome(n)))
}

const parteDoNome = (chave, partes) => (partes > 1 ? hashTexto(chave) % partes : 0)
const estudioCurto = (estudio) => String(estudio || '').split(/\s+-\s+|\s*\(|\s*\//)[0].trim().slice(0, 60)
const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}

function montarCreditosFicha(docsDublagens = [], docsDubladores = [], agora = Date.now(), alvo = ALVO_BYTES) {
  // título, pôster e ano de cada obra: vêm do índice reverso dos dubladores (dublagens/ não guarda)
  const info = {}
  for (const d of docsDubladores) {
    for (const e of Object.values(dadosDe(d).obras || {})) {
      const curta = chaveCurta(e?.chave)
      if (curta && !info[curta] && e.titulo) info[curta] = [String(e.titulo).slice(0, 200), e.poster || null, e.ano ? String(e.ano).slice(0, 4) : null]
    }
  }

  const pessoas = {}
  for (const d of docsDublagens) {
    const dados = dadosDe(d)
    const curta = chaveCurta(dados.chave || d.id)
    const versoes = Array.isArray(dados.ficha?.versoes) ? dados.ficha.versoes : []
    if (!curta || !versoes.length) continue
    for (const v of versoes) {
      for (const [campo, funcao] of Object.entries(FUNCOES)) {
        for (const nome of nomesDaFicha(v?.[campo])) {
          const lista = (pessoas[chaveDeNome(nome)] ||= [])
          if (!lista.some(([c, f]) => c === curta && f === funcao)) {
            lista.push([curta, funcao, estudioCurto(v.estudio) || null, v.ano ? String(v.ano).slice(0, 20) : null])
          }
        }
      }
    }
  }

  const bytes = JSON.stringify(pessoas).length + JSON.stringify(info).length
  const total = Math.max(1, Math.ceil(bytes / alvo))
  const partes = Array.from({ length: total }, () => ({ pessoas: {}, obras: {} }))
  for (const [nome, lista] of Object.entries(pessoas)) {
    const parte = partes[parteDoNome(nome, total)]
    parte.pessoas[nome] = lista
    for (const [curta] of lista) if (info[curta]) parte.obras[curta] = info[curta]
  }
  // `nomes` (e não `pessoas`): as regras de indices/ esperam `pessoas` como mapa (índice de pessoas locais)
  const doc = (p) => ({ versao: 1, atualizadoEm: agora, nomes: JSON.stringify(p.pessoas), obras: JSON.stringify(p.obras) })
  return {
    principal: { ...doc(partes[0]), partes: total },
    extras: partes.slice(1).map(doc),
    pessoas: Object.keys(pessoas).length,
    bytes,
  }
}

const resumoDosCreditos = (r) => ({ pessoas: r.pessoas, bytes: r.bytes, partes: r.principal.partes })

async function gravarCreditosFicha(db, docsDublagens, docsDubladores, agora = Date.now()) {
  const r = montarCreditosFicha(docsDublagens, docsDubladores, agora)
  const indices = db.collection('indices')
  await Promise.all([
    indices.doc('creditosFicha').set(r.principal),
    ...r.extras.map((p, i) => indices.doc(`creditosFicha-${i + 1}`).set(p)),
  ])
  return resumoDosCreditos(r)
}

module.exports = { montarCreditosFicha, gravarCreditosFicha, resumoDosCreditos, chaveDeNome, nomesDaFicha, parteDoNome }
