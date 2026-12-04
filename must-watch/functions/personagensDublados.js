/*
 * O nome brasileiro do personagem no índice do dublador (passo 1c da rotina semanal, functions/rotina.js).
 *
 * O TMDB traz o personagem como no crédito original ("Satoshi" em Pokémon); a ficha da wiki, o nome
 * da dublagem brasileira ("Ash Ketchum"). O app grava esse nome em dublagens/{obra}.atores[ator].personagem
 * (src/utils/personagemDublado.js) — na importação e pela ferramenta "Nomes dos personagens" do
 * Admin, que só mexe no documento da obra. Este passo leva o nome para dubladores/{id}.obras[obra|ator].personagem:
 * a página do dublador passa a dizer "voz de Ash Ketchum" e a busca por personagem (passo 10, com os
 * mesmos documentos) acha "quem dubla o Ash?".
 * O dublador de OUTRO papel do mesmo ator (anime: a seiyū da Nami também faz o Gonbe) fica com o papel
 * dele ("Gonbe"), não com o do ator — campo papel, ou o "como X" antigo da observação
 * (src/utils/papelDublador.js). E a foto do personagem (a imagem da tabela da wiki, já copiada para o
 * nosso Storage) vai junto em personagemImagem: a página do dublador mostra o rosto do personagem.
 * Usa os documentos que a rotina já leu: nenhuma leitura a mais, e só grava as entradas que mudaram.
 * Testes em tests/personagens-dublados.test.mjs.
 */
const { chaveDoDublador } = require('./indices')

const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}
const texto = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '')

// o papel do dublador: o campo, ou o "como X" antigo da observação (igual a src/utils/papelDublador.js)
const papelDe = (d) => texto(d?.papel) || texto((String(d?.observacao || '').match(/(?:^|;\s*)como\s+([^;]+)/i) || [])[1])
const imagemDe = (d) => (typeof d?.imagem === 'string' && /^https:\/\/\S{1,290}$/.test(d.imagem.trim()) ? d.imagem.trim() : null)

/*
 * as entradas do índice com outro personagem ou outra foto de personagem
 *   → [{ dubladorId, chaveIndice, personagem?, personagemImagem? }] (só os campos que mudam;
 *     personagemImagem null = apagar a que estava)
 */
function correcoesDePersonagens(docsDubladores = [], docsDublagens = []) {
  const indice = new Map(docsDubladores.map((d) => [d.id, dadosDe(d).obras || {}]))
  const correcoes = []
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    const chave = String(dados.chave || doc.id)
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      const doAtor = texto(valor?.personagem)
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        const dubladorId = chaveDoDublador(d)
        const chaveIndice = `${chave}|${atorId}`
        const entrada = dubladorId ? indice.get(dubladorId)?.[chaveIndice] : null
        if (!entrada) continue // fora do índice: é a limpeza (passo 1)
        const c = {}
        // o papel dele; sem papel, o nome brasileiro do ator (sem nenhum dos dois, fica o do TMDB)
        const personagem = papelDe(d) || doAtor
        if (personagem && entrada.personagem !== personagem) c.personagem = personagem
        const imagem = imagemDe(d)
        if ((entrada.personagemImagem || null) !== imagem) c.personagemImagem = imagem
        if (Object.keys(c).length) correcoes.push({ dubladorId, chaveIndice, ...c })
      }
    }
  }
  return correcoes
}

// os campos que a correção traz (personagem e/ou personagemImagem)
const camposDe = (c) => Object.fromEntries(['personagem', 'personagemImagem'].filter((k) => k in c).map((k) => [k, c[k]]))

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
    for (const c of lista) {
      const nova = { ...obras[c.chaveIndice], ...camposDe(c) }
      if (nova.personagemImagem === null) delete nova.personagemImagem
      obras[c.chaveIndice] = nova
    }
    return { id: d.id, data: () => ({ ...dados, obras }) }
  })
}

// grava só os campos que mudaram em cada entrada (a foto que saiu é apagada)
// partesDe(id): quantas partes o dublador tem (0 = não dividido; indiceDublador.js)
async function gravarPersonagens(db, correcoes, partesDe = () => 0) {
  const { atualizacoesPorDocumento } = require('./indiceDublador')
  const { FieldPath, FieldValue } = require('firebase-admin/firestore')
  const mapa = porDublador(correcoes)
  const escritor = db.bulkWriter()
  let falhas = 0
  for (const [id, lista] of mapa) {
    const docs = atualizacoesPorDocumento(db, id, lista, partesDe(id), (c) => Object.entries(camposDe(c))
      .flatMap(([campo, valor]) => [new FieldPath('obras', c.chaveIndice, campo), valor ?? FieldValue.delete()]))
    for (const { ref, pares } of docs) escritor.update(ref, ...pares).catch(() => { falhas++ })
  }
  await escritor.close()
  return { dubladores: mapa.size, falhas }
}

module.exports = { correcoesDePersonagens, comPersonagens, gravarPersonagens }
