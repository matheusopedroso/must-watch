/*
 * O nome brasileiro do personagem no índice do dublador (passo 1c da rotina semanal, functions/rotina.js).
 *
 * O TMDB traz o personagem como no crédito original ("Satoshi" em Pokémon); a ficha da wiki, o nome
 * da dublagem brasileira ("Ash Ketchum"). O app grava esse nome em dublagens/{obra}.atores[ator].personagem
 * (src/utils/personagemDublado.js) — na importação e pela ferramenta "Nomes dos personagens" do
 * Admin, que só mexe no documento da obra. Este passo leva o nome para dubladores/{id}.obras[obra|ator].personagem:
 * a página do dublador passa a dizer "voz de Ash Ketchum" e a busca por personagem (passo 10, com os
 * mesmos documentos) acha "quem dubla o Ash?".
 * Usa os documentos que a rotina já leu: nenhuma leitura a mais, e só grava as entradas que mudaram.
 * Testes em tests/personagens-dublados.test.mjs.
 */
const { chaveDoDublador } = require('./indices')

const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}
const texto = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '')

/* as entradas do índice com outro nome de personagem → [{ dubladorId, chaveIndice, personagem }] */
function correcoesDePersonagens(docsDubladores = [], docsDublagens = []) {
  const indice = new Map(docsDubladores.map((d) => [d.id, dadosDe(d).obras || {}]))
  const correcoes = []
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    const chave = String(dados.chave || doc.id)
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      const personagem = texto(valor?.personagem)
      if (!personagem) continue
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        const dubladorId = chaveDoDublador(d)
        const chaveIndice = `${chave}|${atorId}`
        const entrada = dubladorId ? indice.get(dubladorId)?.[chaveIndice] : null
        if (!entrada || entrada.personagem === personagem) continue // fora do índice: é a limpeza (passo 1)
        correcoes.push({ dubladorId, chaveIndice, personagem })
      }
    }
  }
  return correcoes
}

const porDublador = (correcoes) => {
  const mapa = new Map()
  for (const c of correcoes) {
    if (!mapa.has(c.dubladorId)) mapa.set(c.dubladorId, [])
    mapa.get(c.dubladorId).push(c)
  }
  return mapa
}

// cópia dos documentos com os nomes (o resto da rotina, como a busca por personagem, já usa)
function comPersonagens(docsDubladores, correcoes) {
  const mapa = porDublador(correcoes)
  return docsDubladores.map((d) => {
    const lista = mapa.get(d.id)
    if (!lista) return d
    const dados = dadosDe(d)
    const obras = { ...(dados.obras || {}) }
    for (const c of lista) obras[c.chaveIndice] = { ...obras[c.chaveIndice], personagem: c.personagem }
    return { id: d.id, data: () => ({ ...dados, obras }) }
  })
}

// grava só o campo do personagem de cada entrada
async function gravarPersonagens(db, correcoes) {
  const { FieldPath } = require('firebase-admin/firestore')
  const mapa = porDublador(correcoes)
  const escritor = db.bulkWriter()
  let falhas = 0
  for (const [id, lista] of mapa) {
    const pares = lista.flatMap((c) => [new FieldPath('obras', c.chaveIndice, 'personagem'), c.personagem])
    escritor.update(db.collection('dubladores').doc(id), ...pares).catch(() => { falhas++ })
  }
  await escritor.close()
  return { dubladores: mapa.size, falhas }
}

module.exports = { correcoesDePersonagens, comPersonagens, gravarPersonagens }
