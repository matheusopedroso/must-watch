/*
 * Os vínculos com a Dublagem Wiki (Admin → Auditoria → "Conferir vínculos com a wiki"): de cada
 * obra com dublagem importada da wiki, a página usada e os dois anos — o da obra (dos índices
 * dos dubladores, que guardam o ano de cada obra) e o da página (gravado na importação desde
 * 19/10, ou o que está no nome da página, "Aladdin (2019)"). Montado pela rotina semanal com os
 * documentos que ela JÁ leu: nenhuma leitura a mais; 1 gravação por semana.
 *
 *   indices/vinculosWiki → { versao: 1, atualizadoEm, total, cortado, itens: JSON }
 *     itens = [[chave, tituloDaPagina, anoObra, anoPagina, revid, importadoEm], …]
 *
 * O revid (a edição lida) e o importadoEm (ms) servem também para "Páginas que mudaram desde a
 * importação": o navegador compara com a última edição de cada página (src/utils/paginasAlteradas.js).
 *
 * O servidor não consegue ler a wiki (o Fandom barra os servidores do Google): quem confere o
 * ano das páginas que não o têm no nome é o navegador do admin (src/utils/vinculosWiki.js).
 */
const ALVO_BYTES = 900_000

const anoValido = (v) => {
  const a = String(v || '').match(/\b(18|19|20)\d{2}\b/)
  return a ? a[0] : null
}
/* "Aladdin (2019)", "Aladdin (filme de 2019)" → "2019"; sem ano no nome → null */
const anoNoTitulo = (titulo) => anoValido((String(titulo || '').match(/\(([^)]*)\)\s*$/) || [])[1])

/* o título da página: o gravado, ou o que está no link (".../wiki/Aladdin_(2019)") */
function tituloDaFonte(fonte) {
  if (fonte?.titulo) return String(fonte.titulo)
  const url = String(fonte?.url || '')
  if (!url.includes('/wiki/')) return null
  try { return decodeURIComponent(url.split('/wiki/')[1].split(/[?#]/)[0]).replace(/_/g, ' ') } catch { return null }
}

function montarVinculosWiki(docsDublagens = [], docsDubladores = [], agora = Date.now(), alvo = ALVO_BYTES) {
  // o ano de cada obra, pelos índices dos dubladores (dubladores/{id}.obras[…].ano)
  const anos = new Map()
  for (const d of docsDubladores) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    for (const e of Object.values(dados.obras || {})) {
      if (e?.chave && !anos.has(e.chave) && anoValido(e.ano)) anos.set(e.chave, anoValido(e.ano))
    }
  }
  const itens = []
  for (const d of docsDublagens) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const chave = dados.chave || d.id
    const titulo = tituloDaFonte(dados.fonte)
    if (!chave || !titulo || !String(dados.fonte?.url || '').includes('/wiki/')) continue
    itens.push([
      String(chave),
      titulo,
      anoValido(dados.fonte.anoObra) || anos.get(chave) || null,
      anoValido(dados.fonte.anoPagina) || anoNoTitulo(titulo),
      Number(dados.fonte.revid) || null,
      Number(dados.fonte.importadoEm) || null,
    ])
  }
  itens.sort((a, b) => a[0].localeCompare(b[0]))
  // cabe num documento só (o limite é 1 MiB): se passar, corta e avisa
  let lista = itens
  let texto = JSON.stringify(lista)
  while (texto.length > alvo && lista.length) {
    lista = lista.slice(0, Math.floor(lista.length * 0.9))
    texto = JSON.stringify(lista)
  }
  return { versao: 1, atualizadoEm: agora, total: lista.length, cortado: itens.length - lista.length, itens: texto }
}

async function gravarVinculosWiki(db, docsDublagens, docsDubladores, agora = Date.now()) {
  const doc = montarVinculosWiki(docsDublagens, docsDubladores, agora)
  await db.collection('indices').doc('vinculosWiki').set(doc)
  return { total: doc.total, cortado: doc.cortado, bytes: doc.itens.length }
}

module.exports = { montarVinculosWiki, gravarVinculosWiki, anoNoTitulo, tituloDaFonte }
