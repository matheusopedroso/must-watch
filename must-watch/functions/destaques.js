/*
 * Faixa "Com a voz de…" da Início: 7 dubladores da semana (um por dia), cada um com até 12
 * títulos que dublou. Montada pela rotina semanal (rotina.js) com os documentos de dubladores/
 * que ela JÁ leu — nenhuma leitura a mais; 1 gravação por semana:
 *   indices/dublagemDestaques → { versao: 1, atualizadoEm, semana, dados: JSON }
 *   dados = [[id, nome, foto, totalDeObras, [[chave, titulo, poster, ano, personagem], ...]], ...]
 * Quem entra: dubladores com foto e pelo menos MIN_OBRAS títulos com pôster; dos 60 com mais
 * títulos, 7 sorteados com a semana como semente (muda toda semana, igual para todos).
 */
const SEMANA_MS = 7 * 86_400_000
const MIN_OBRAS = 12
const CANDIDATOS = 60
const POR_SEMANA = 7
const OBRAS_POR_DUBLADOR = 12

// sorteio repetível: mesma semente → mesma ordem (mulberry32)
function aleatorio(semente) {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function embaralhar(lista, sorte) {
  const l = [...lista]
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(sorte() * (i + 1))
    ;[l[i], l[j]] = [l[j], l[i]]
  }
  return l
}
const cortar = (v, max) => (v ? String(v).slice(0, max) : null)

function montarDestaquesDublagem(docs = [], agora = Date.now()) {
  const semana = Math.floor(agora / SEMANA_MS)
  const candidatos = []
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const nome = String(dados.nome || '').trim()
    if (!nome || dados.desativado) continue
    const porChave = new Map()
    let foto = dados.foto || null
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      if (!e?.chave || !e.poster || porChave.has(e.chave)) continue
      porChave.set(e.chave, [String(e.chave), cortar(e.titulo, 120), String(e.poster), e.ano ? String(e.ano).slice(0, 4) : null, cortar(e.personagem, 80)])
      if (!foto && e.dubladorFoto) foto = e.dubladorFoto
    }
    if (!foto || porChave.size < MIN_OBRAS) continue
    candidatos.push({ id: d.id, nome: nome.slice(0, 120), foto: String(foto), obras: [...porChave.values()] })
  }
  const topo = candidatos.sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome)).slice(0, CANDIDATOS)
  const sorte = aleatorio(semana)
  const escolhidos = embaralhar(topo, sorte).slice(0, POR_SEMANA)
    .map((c) => [c.id, c.nome, c.foto, c.obras.length, embaralhar(c.obras, sorte).slice(0, OBRAS_POR_DUBLADOR)])
  return { versao: 1, atualizadoEm: agora, semana, dados: JSON.stringify(escolhidos) }
}

async function gravarDestaquesDublagem(db, docsDubladores, agora = Date.now()) {
  const doc = montarDestaquesDublagem(docsDubladores, agora)
  await db.collection('indices').doc('dublagemDestaques').set(doc)
  return { dubladores: JSON.parse(doc.dados).length, bytes: doc.dados.length }
}

module.exports = { montarDestaquesDublagem, gravarDestaquesDublagem }
