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

/* "Orlando Viggiani" / "ORLANDO  VIGGIÁNI" → "orlando viggiani" (o mesmo de src/utils/creditosFicha.js) */
const chaveDeNome = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/*
 * Os nomes de um campo da ficha: a MESMA regra da tela (src/utils/pessoasDaFicha.js, pelo bundle):
 * "Hermes Baroli / (6ª Temporada) / Guilherme Marques", "Fulano e Ciclano", "Fulano & Ciclano"
 */
const { pessoasDaFicha: nomesDaFicha, creditosDaObra, aplicarFichaNoIndice, idParteCreditos, MAXIMO_PARTE_CREDITOS } = require('./gerado/dublagem.cjs')

const parteDoNome = (chave, partes) => (partes > 1 ? hashTexto(chave) % partes : 0)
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

  // a mesma regra por obra da atualização na hora (src/utils/creditosFichaIndice.js)
  const pessoas = {}
  for (const d of docsDublagens) {
    const dados = dadosDe(d)
    const curta = chaveCurta(dados.chave || d.id)
    if (!curta || !Array.isArray(dados.ficha?.versoes) || !dados.ficha.versoes.length) continue
    for (const [nome, entradas] of Object.entries(creditosDaObra(curta, dados.ficha))) {
      pessoas[nome] = [...(pessoas[nome] || []), ...entradas]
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

/*
 * A equipe de cada estúdio, das mesmas fichas: quem mais dirigiu e quem mais traduziu as dublagens
 * feitas ali (a ficha do estúdio). Cada versão da ficha conta para o estúdio dela (a 2ª dublagem de
 * outro estúdio conta lá). Os nomes como estão na ficha; juntados pelo nome normalizado.
 *   → Map(slug → { d: [[nome, títulos], …], t: [[nome, títulos], …] })  (os `maximo` primeiros)
 */
function equipeDosEstudios(docsDublagens = [], maximo = 8) {
  const { limparNomeEstudio, slugEstudio } = require('./vinculos')
  const porEstudio = new Map()
  for (const d of docsDublagens) {
    const dados = dadosDe(d)
    const chave = String(dados.chave || d.id)
    for (const v of Array.isArray(dados.ficha?.versoes) ? dados.ficha.versoes : []) {
      const nomeEstudio = limparNomeEstudio(v?.estudio)
      const slug = nomeEstudio ? slugEstudio(nomeEstudio) : ''
      if (!slug) continue
      const equipe = porEstudio.get(slug) || porEstudio.set(slug, { d: new Map(), t: new Map() }).get(slug)
      for (const [campo, funcao] of [['direcao', 'd'], ['traducao', 't']]) {
        for (const nome of nomesDaFicha(v?.[campo])) {
          const k = chaveDeNome(nome)
          if (!k) continue
          const atual = equipe[funcao].get(k) || equipe[funcao].set(k, { nome: String(nome).slice(0, 80), obras: new Set() }).get(k)
          atual.obras.add(chave)
        }
      }
    }
  }
  const primeiros = (mapa) => [...mapa.values()]
    .map((p) => [p.nome, p.obras.size])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
    .slice(0, maximo)
  return new Map([...porEstudio].map(([slug, e]) => [slug, { d: primeiros(e.d), t: primeiros(e.t) }]).filter(([, e]) => e.d.length || e.t.length))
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

/*
 * Editor salvou uma ficha (functions/editores.js): acerta direção e tradução na hora, a mesma
 * atualização que o admin faz pelo app (services/firebase/indices.js). Numa transação.
 */
async function atualizarCreditosDaFicha(db, chave, ficha, obra = {}) {
  const ref = (n) => db.collection('indices').doc(idParteCreditos(n))
  return db.runTransaction(async (t) => {
    const principal = await t.get(ref(0))
    if (!principal.exists) return false
    const total = Math.max(1, Number(principal.data().partes) || 1)
    const extras = []
    for (let n = 1; n < total; n++) extras.push(await t.get(ref(n)))
    const mudancas = aplicarFichaNoIndice([principal.data(), ...extras.map((e) => (e.exists ? e.data() : {}))], chave, ficha, obra)
    if (mudancas.some((m) => Buffer.byteLength(m.dados.nomes) + Buffer.byteLength(m.dados.obras) > MAXIMO_PARTE_CREDITOS)) return false
    for (const m of mudancas) t.set(ref(m.n), m.dados, { merge: true })
    return true
  })
}

module.exports = { equipeDosEstudios, atualizarCreditosDaFicha, montarCreditosFicha, gravarCreditosFicha, resumoDosCreditos, chaveDeNome, nomesDaFicha, parteDoNome }
