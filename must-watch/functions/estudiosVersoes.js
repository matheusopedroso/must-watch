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

const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}

// "MGE Studios / (1ª-5ª Temporada)" → ['MGE Studios']: só os nomes, sem o trecho entre parênteses
const nomesDoCampo = (valor) => String(valor || '').split(/\s+\/\s+/)
  .map((p) => limparNomeEstudio(p.replace(/\([^)]*\)/g, '')))
  .filter(Boolean)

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
async function gravarCorrecoes(db, correcoes) {
  const { FieldPath } = require('firebase-admin/firestore')
  const porDublador = new Map()
  for (const c of correcoes) {
    if (!porDublador.has(c.dubladorId)) porDublador.set(c.dubladorId, [])
    porDublador.get(c.dubladorId).push(c)
  }
  const escritor = db.bulkWriter()
  let falhas = 0
  for (const [id, lista] of porDublador) {
    const pares = lista.flatMap((c) => [
      new FieldPath('obras', c.chaveIndice, 'estudio'), c.estudio,
      new FieldPath('obras', c.chaveIndice, 'estudios'), c.estudios,
    ])
    escritor.update(db.collection('dubladores').doc(id), ...pares).catch(() => { falhas++ })
  }
  await escritor.close()
  return { dubladores: porDublador.size, falhas }
}

module.exports = { estudiosEsperados, estudiosDaEntrada, correcoesDeEstudios, comCorrecoes, gravarCorrecoes }
