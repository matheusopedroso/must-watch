/*
 * "A voz que mais te acompanhou" (Retrospectiva do app): quem dublou cada obra, num índice
 * compacto que o app lê para cruzar com o histórico da pessoa — no aparelho, sem consulta por
 * título. Montado pela rotina semanal (rotina.js) com os documentos de dubladores/ que ela JÁ
 * leu: nenhuma leitura a mais; 1 gravação por parte, por semana.
 *
 *   indices/vozesDasObras     → { versao: 1, atualizadoEm, partes: N, ids: JSON, obras: JSON }
 *   indices/vozesDasObras-1…  → { versao: 1, atualizadoEm, obras: JSON }   (só se N > 1)
 *     ids   = ["7339", "mw-fulano", …]             (cada dublador uma vez)
 *     obras = { "f603": [0, 12], "s1399": [4], … }  (chave curta → posições em `ids`)
 *
 *   indices/obrasDubladas     → { versao: 1, atualizadoEm, total, obras: "f603 s1399 …" }
 *     só as obras com voz cadastrada: o selo "Dublado" dos pôsteres e o filtro "Com dublagem" do
 *     Descobrir (o app lê 1 vez por dia, src/utils/vozes.js → lerObrasDubladas)
 *
 * Chave curta: "filme:603" → "f603", "serie:1399" → "s1399". A obra fica na parte
 * hash(chave curta) % N, igual a src/utils/vozes.js (o app só lê as partes de que precisa).
 * Dublador desativado não entra.
 */
const ALVO_BYTES = 800_000 // por documento (o limite do Firestore é 1 MiB)
const PREFIXO = { filme: 'f', serie: 's' }

function chaveCurta(chave) {
  const [tipo, id] = String(chave || '').split(':')
  return PREFIXO[tipo] && /^\d+$/.test(id || '') ? `${PREFIXO[tipo]}${id}` : null
}

// FNV-1a 32 bits: estável entre execuções (o mesmo de src/utils/vozes.js)
function hashTexto(texto) {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0
  return h
}
const parteDaObra = (curta, partes) => (partes > 1 ? hashTexto(curta) % partes : 0)

function montarVozesDasObras(docs = [], agora = Date.now(), alvo = ALVO_BYTES) {
  const ids = []
  const obras = {}
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    if (!String(dados.nome || '').trim() || dados.desativado) continue
    let posicao = null
    const vistas = new Set()
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      const curta = chaveCurta(e?.chave)
      if (!curta || vistas.has(curta)) continue
      vistas.add(curta)
      if (posicao === null) { posicao = ids.length; ids.push(String(d.id)) }
      ;(obras[curta] ||= []).push(posicao)
    }
  }
  const textoIds = JSON.stringify(ids)
  const bytes = textoIds.length + JSON.stringify(obras).length
  const total = Math.max(1, Math.ceil(bytes / alvo))
  const partes = Array.from({ length: total }, () => ({}))
  for (const [curta, lista] of Object.entries(obras)) partes[parteDaObra(curta, total)][curta] = lista
  // indices/obrasDubladas: só as chaves curtas, para o selo "Dublado" e o filtro do Descobrir
  const chaves = Object.keys(obras).sort()
  return {
    principal: { versao: 1, atualizadoEm: agora, partes: total, ids: textoIds, obras: JSON.stringify(partes[0]) },
    extras: partes.slice(1).map((p) => ({ versao: 1, atualizadoEm: agora, obras: JSON.stringify(p) })),
    dubladas: { versao: 1, atualizadoEm: agora, total: chaves.length, obras: chaves.join(' ') },
    dubladores: ids.length,
    obras: Object.keys(obras).length,
    bytes,
  }
}

// o que vai para o relatório da rotina
const resumoDasVozes = (r) => ({ dubladores: r.dubladores, obras: r.obras, bytes: r.bytes, partes: r.principal.partes })

async function gravarVozesDasObras(db, docsDubladores, agora = Date.now()) {
  const r = montarVozesDasObras(docsDubladores, agora)
  const indices = db.collection('indices')
  await Promise.all([
    indices.doc('vozesDasObras').set(r.principal),
    ...r.extras.map((p, i) => indices.doc(`vozesDasObras-${i + 1}`).set(p)),
    indices.doc('obrasDubladas').set(r.dubladas),
  ])
  return resumoDasVozes(r)
}

module.exports = { montarVozesDasObras, gravarVozesDasObras, resumoDasVozes, chaveCurta, hashTexto, parteDaObra }
