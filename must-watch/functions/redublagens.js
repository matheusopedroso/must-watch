/*
 * Redublagens: as obras com mais de uma dublagem (a ficha tem 2+ versões), para a página
 * /redublagens do app. Montado pela rotina semanal (rotina.js) com os documentos de dublagens/ e
 * dubladores/ que ela JÁ leu: nenhuma leitura a mais; 1 gravação por semana.
 *
 *   indices/redublagens → { versao: 1, atualizadoEm, total, itens: JSON }
 *     itens = [["f11", "Star Wars", "/poster.jpg", "1977", [["Herbert Richers", "1980"], ["Delart", "2011"]]], …]
 *             (obra curta, título, pôster, ano, [estúdio, ano] de cada dublagem)
 *
 * O título, o pôster e o ano vêm dos índices dos dubladores (dubladores/{id}.obras), que já os
 * guardam; obra sem nenhum dublador com esses dados fica de fora (não haveria o que mostrar).
 */
const { chaveCurta } = require('./vozes')

/* "MGE Studios / (1ª-5ª Temporada)" → "MGE Studios" */
const nomeDoEstudio = (valor) => String(valor || '').split(/\s*\/\s*|\s*\(/)[0].replace(/\[\[|\]\]/g, '').trim().slice(0, 60)
const anoValido = (v) => (String(v || '').match(/\b(18|19|20)\d{2}\b/) || [])[0] || ''

function montarRedublagens(docsDublagens = [], docsDubladores = [], agora = Date.now()) {
  const obras = new Map() // curta → [titulo, poster, ano]
  for (const d of docsDubladores) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      const curta = chaveCurta(e?.chave)
      if (curta && e.titulo && !obras.has(curta)) obras.set(curta, [String(e.titulo), e.poster || null, anoValido(e.ano)])
    }
  }
  const itens = []
  for (const d of docsDublagens) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const versoes = Array.isArray(dados.ficha?.versoes) ? dados.ficha.versoes : []
    if (versoes.length < 2) continue
    const curta = chaveCurta(dados.chave || d.id)
    const info = curta && obras.get(curta)
    if (!info) continue
    itens.push([curta, ...info, versoes.map((v) => [nomeDoEstudio(v?.estudio), anoValido(v?.ano)])])
  }
  // mais dublagens primeiro; empate: a obra mais nova
  itens.sort((a, b) => b[4].length - a[4].length || String(b[3]).localeCompare(String(a[3])))
  return { versao: 1, atualizadoEm: agora, total: itens.length, itens: JSON.stringify(itens) }
}

async function gravarRedublagens(db, docsDublagens, docsDubladores, agora = Date.now()) {
  const doc = montarRedublagens(docsDublagens, docsDubladores, agora)
  await db.collection('indices').doc('redublagens').set(doc)
  return { total: doc.total, bytes: doc.itens.length }
}

module.exports = { montarRedublagens, gravarRedublagens, nomeDoEstudio }
