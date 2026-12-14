/*
 * Estúdio de cada versão no índice do dublador (passo 1b da rotina semanal, functions/rotina.js).
 *
 * Quem dubla em mais de uma versão de uma obra (O Estranho Mundo de Jack: Marcelo Coutinho na
 * Double Sound, 1998, e na Delart, 2011) é de mais de um estúdio. O app já grava os dois em
 * dubladores/{id}.obras[obra|ator].estudios ao salvar (src/services/firebase/dublagens/obra.js),
 * e a função espelharVinculos leva isso para vinculos/ e para a página de cada estúdio.
 * Este passo acerta o que o app não alcança:
 *   - as dublagens salvas antes disso;
 *   - a ficha editada depois (estúdio de uma versão trocado, versão removida).
 * Usa os documentos que a rotina já leu (dublagens/ e dubladores/): nenhuma leitura a mais, e só
 * grava as entradas que mudaram. As mesmas regras do app: src/utils/estudiosDublagem.js
 * (estudiosDasVersoes/nomesDosEstudios); tests/estudios-versoes.test.mjs confere os dois.
 */
const { limparNomeEstudio, slugEstudio } = require('./vinculos')
const { chaveDoDublador } = require('./indices')
const { versoesTrocadas } = require('./gerado/dublagem.cjs')

const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}

// o mesmo que estudioUnicoDaVersao do app (src/utils/estudiosDublagem.js): um estúdio só, sem o
// trecho de temporada ("Rio Art 7ª", "Tecniart 4ª Temporada"); dividido entre estúdios, nenhum
const TRECHO_TEMPORADA = /\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i
function estudioUnicoDaVersao(valor) {
  const nomes = String(valor || '').split(/\s+\/\s+/)
    .map((p) => limparNomeEstudio(p.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(TRECHO_TEMPORADA, '')))
    .filter(Boolean)
  return nomes.length === 1 ? nomes[0] : null
}
const nomesDoCampo = (valor) => [estudioUnicoDaVersao(valor)].filter(Boolean)

// todos os estúdios de um dublador da lista da obra, com os das versões dele (sem repetir)
function estudiosEsperados(d, versoes = []) {
  const ids = new Set(Array.isArray(d?.versoes) ? d.versoes : [])
  const proprios = Array.isArray(d?.estudios) && d.estudios.length
    ? d.estudios.map((e) => (typeof e === 'string' ? e : e?.nome))
    : [d?.estudio]
  const daVersao = versoes.filter((v) => ids.has(v?.id)).flatMap((v) => nomesDoCampo(v.estudio))
  const nomes = []
  for (const nome of [...proprios.map(limparNomeEstudio), ...daVersao]) {
    if (nome && !nomes.some((n) => slugEstudio(n) === slugEstudio(nome))) nomes.push(nome)
  }
  return nomes
}

// os nomes da entrada do índice, como a função de vínculos lê (principal + lista)
function estudiosDaEntrada(e) {
  const brutos = [e?.estudio, ...(Array.isArray(e?.estudios) ? e.estudios : [])].map((x) => (x && typeof x === 'object' ? x.nome : x))
  const nomes = []
  for (const nome of brutos.map(limparNomeEstudio)) if (nome && !nomes.some((n) => slugEstudio(n) === slugEstudio(nome))) nomes.push(nome)
  return nomes
}

const mesmosEstudios = (a, b) => {
  const x = new Set(a.map(slugEstudio))
  const y = new Set(b.map(slugEstudio))
  return x.size === y.size && [...x].every((s) => y.has(s))
}

/*
 * As entradas do índice que precisam de outros estúdios: só obras com 2+ versões na ficha (nas
 * outras, nada muda). → [{ dubladorId, chaveIndice, estudio, estudios }]
 *   estudios: null quando sobra um só (o campo é a lista "mais de um")
 */
function correcoesDeEstudios(docsDubladores = [], docsDublagens = []) {
  const indice = new Map(docsDubladores.map((d) => [d.id, dadosDe(d).obras || {}]))
  const correcoes = []
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    const versoes = Array.isArray(dados.ficha?.versoes) ? dados.ficha.versoes.filter((v) => v?.id) : []
    if (versoes.length < 2) continue
    const chave = String(dados.chave || doc.id)
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        const dubladorId = chaveDoDublador(d)
        const chaveIndice = `${chave}|${atorId}`
        const entrada = dubladorId ? indice.get(dubladorId)?.[chaveIndice] : null
        if (!entrada) continue // fora do índice: é a limpeza (passo 1) que cuida
        const esperados = estudiosEsperados(d, versoes)
        if (!esperados.length || mesmosEstudios(esperados, estudiosDaEntrada(entrada))) continue
        correcoes.push({
          dubladorId,
          chaveIndice,
          estudio: limparNomeEstudio(entrada.estudio) && esperados.some((n) => slugEstudio(n) === slugEstudio(entrada.estudio))
            ? limparNomeEstudio(entrada.estudio)
            : esperados[0],
          estudios: esperados.length > 1 ? esperados : null,
        })
      }
    }
  }
  return correcoes
}

/*
 * Quanto da base já tem as vozes ligadas às versões: obras com 2+ dublagens na ficha, e nelas
 * quantos dubladores ainda sem versão marcada (importados antes de 13/10 ou cadastrados à mão).
 * Esses só ganham o 2º estúdio quando a versão for marcada — pela wiki ou no editor.
 * → { obras, dubladores, semVersao, exemplos: ['Título (chave): 12 de 15 sem versão'] }
 */
function resumoDasVersoes(docsDublagens = []) {
  const r = { obras: 0, dubladores: 0, semVersao: 0, exemplos: [] }
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    if (!Array.isArray(dados.ficha?.versoes) || dados.ficha.versoes.length < 2) continue
    r.obras++
    let total = 0
    let sem = 0
    for (const valor of Object.values(dados.atores || {})) {
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        total++
        if (!Array.isArray(d?.versoes) || !d.versoes.length) sem++
      }
    }
    r.dubladores += total
    r.semVersao += sem
    if (sem && r.exemplos.length < 5) r.exemplos.push(`${dados.chave || doc.id}: ${sem} de ${total} sem versão`)
  }
  return r
}

/*
 * A fila da ferramenta "Completar versões pela wiki" (Admin → Dublagens), gravada em
 * indices/versoesPendentes: as obras com 2+ dublagens na ficha, página da wiki ligada e voz
 * sem versão marcada. O título sai do índice dos dubladores (a obra não guarda o nome).
 *   { obras: [{ c: chave, t: título, p: página da wiki ('' = procurar), s: sem versão, n: total }], semPagina, atualizadoEm,
 *     trocadas: [{ c, t, e: [estúdios que faltam na ficha], n: vozes }] }
 * `trocadas`: obras estragadas pela importação que trocava a ficha (src/utils/versoesTrocadas.js),
 * lista "Versões trocadas" da Auditoria. Campos curtos: é um documento só, lido uma vez pelo admin.
 */
function listaDePendentes(docsDublagens = [], docsDubladores = []) {
  const titulos = new Map()
  for (const d of docsDubladores) {
    for (const e of Object.values(dadosDe(d).obras || {})) if (e?.chave && e.titulo && !titulos.has(e.chave)) titulos.set(String(e.chave), String(e.titulo).slice(0, 120))
  }
  const obras = []
  const trocadas = []
  let semPagina = 0
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    const faltando = versoesTrocadas(dados.atores, dados.ficha)
    if (faltando.length) {
      const c = String(dados.chave || doc.id)
      trocadas.push({ c, t: titulos.get(c) || c, e: faltando.map((f) => f.estudio), n: faltando.reduce((s, f) => s + f.vozes, 0) })
    }
    if (!Array.isArray(dados.ficha?.versoes) || dados.ficha.versoes.length < 2) continue
    const listas = Object.values(dados.atores || {}).flatMap((v) => (Array.isArray(v?.lista) ? v.lista : []))
    const sem = listas.filter((d) => !Array.isArray(d?.versoes) || !d.versoes.length).length
    if (!sem) continue
    const chave = String(dados.chave || doc.id)
    // a página: o título salvo na fonte ou o do link (".../wiki/Título") — SÓ quando a fonte é a wiki. A obra que
    // veio do DubLanet ou do AniList (o lote do DubLanet, dez/2026) tem na fonte o título do TÓPICO ("007 Contra
    // Goldfinger"): procurado na wiki, dava "The page you specified doesn't exist"
    const url = String(dados.fonte?.url || '')
    const daWiki = /fandom\.com|wikia/i.test(url)
    const pagina = !daWiki ? '' : dados.fonte?.titulo || (url.includes('/wiki/') ? decodeURIComponent(url.split('/wiki/')[1].split(/[?#]/)[0]).replace(/_/g, ' ') : '')
    // sem página da wiki (veio do DubLanet/AniList, ou nunca teve): entra com p vazio e a ferramenta procura pelo
    // título, aceitando só a página com as mesmas dublagens (services/completarVersoes.js)
    if (!pagina) semPagina++
    obras.push({ c: chave, t: titulos.get(chave) || chave, p: String(pagina).slice(0, 200), s: sem, n: listas.length })
  }
  return { obras: obras.sort((a, b) => b.s - a.s), semPagina, trocadas: trocadas.sort((a, b) => b.n - a.n).slice(0, 500) }
}

async function gravarPendentes(db, lista, agora = Date.now()) {
  await db.collection('indices').doc('versoesPendentes').set({ ...lista, total: lista.obras.length, atualizadoEm: agora })
}

// cópia dos documentos com as correções (para o resto da rotina usar os dados certos)
function comCorrecoes(docsDubladores, correcoes) {
  const porDublador = new Map()
  for (const c of correcoes) {
    if (!porDublador.has(c.dubladorId)) porDublador.set(c.dubladorId, [])
    porDublador.get(c.dubladorId).push(c)
  }
  return docsDubladores.map((d) => {
    const lista = porDublador.get(d.id)
    if (!lista) return d
    const dados = dadosDe(d)
    const obras = { ...(dados.obras || {}) }
    for (const c of lista) obras[c.chaveIndice] = { ...obras[c.chaveIndice], estudio: c.estudio, estudios: c.estudios }
    return { id: d.id, data: () => ({ ...dados, obras }) }
  })
}

// grava só os dois campos de cada entrada (a função espelharVinculos leva para vinculos/ e estúdios)
// partesDe(id): quantas partes o dublador tem (0 = não dividido; indiceDublador.js)
async function gravarCorrecoes(db, correcoes, partesDe = () => 0) {
  const { atualizacoesPorDocumento } = require('./indiceDublador')
  const { FieldPath, FieldValue } = require('firebase-admin/firestore')
  const ouApaga = (v) => (v === null || v === undefined || (Array.isArray(v) && !v.length) ? FieldValue.delete() : v) // vazio não fica no índice
  const porDublador = new Map()
  for (const c of correcoes) {
    if (!porDublador.has(c.dubladorId)) porDublador.set(c.dubladorId, [])
    porDublador.get(c.dubladorId).push(c)
  }
  const escritor = db.bulkWriter()
  let falhas = 0
  for (const [id, lista] of porDublador) {
    const docs = atualizacoesPorDocumento(db, id, lista, partesDe(id), (c) => [
      new FieldPath('obras', c.chaveIndice, 'estudio'), ouApaga(c.estudio),
      new FieldPath('obras', c.chaveIndice, 'estudios'), ouApaga(c.estudios),
    ])
    for (const { ref, pares } of docs) escritor.update(ref, ...pares).catch(() => { falhas++ })
  }
  await escritor.close()
  return { dubladores: porDublador.size, falhas }
}

module.exports = { estudioUnicoDaVersao, estudiosEsperados, estudiosDaEntrada, correcoesDeEstudios, resumoDasVersoes, listaDePendentes, gravarPendentes, comCorrecoes, gravarCorrecoes }
