/*
 * Etapa 3 do plano claude/plano-dados-publicos-na-borda.md: o SERVIDOR (previaLink, mapaDoSite) lê os
 * dados públicos pela borda — a cópia de 1 hora do Worker mustwatch-borda (cloudflare/borda.js) — antes
 * do Firestore. Medido em 30/11/2026: a prévia de link recebia ~5 mil pedidos por dia (quase só robôs),
 * com 1 a 3 leituras cada; pela borda, o mesmo documento vira ~1 leitura por hora.
 *
 * Mesmas garantias do app (services/borda.js):
 *   - só os documentos e índices abertos (documentoPublico / indicePublico, src/utils/dadosPublicos.js);
 *   - borda lenta (ESPERA) ou fora: lê do Firestore, como antes — nada depende dela;
 *   - a resposta só vale com o carimbo da borda (X-Borda: 1), senão o Hosting devolveria o app.html.
 * Testes: tests/borda-servidor.test.mjs.
 */
const { documentoPublico, caminhoDoDocumento, caminhoDoEstudio, caminhoDasPartesDoDublador, camposDoFirestore, caminhoDoIndice, indicePublico, ehRespostaDaBorda } = require('./gerado/dublagem.cjs')

const SITE = 'https://mustwatch.com.br'
const ESPERA = 3000 // ms

async function pedir(caminho, buscar) {
  const controle = new AbortController()
  const relogio = setTimeout(() => controle.abort(), ESPERA)
  try {
    const r = await buscar(`${SITE}${caminho}`, { signal: controle.signal, headers: { accept: 'application/json', 'user-agent': 'mustwatch-servidor' } })
    return r?.ok ? r : null
  } catch {
    return null
  } finally {
    clearTimeout(relogio)
  }
}

/*
 * criarLeitor(db, { buscar }) → { doc, partesDoEstudio, indice, contagem }
 *   doc(colecao, id) → { ok, dados } (dados null = não existe; ok false = nem borda nem banco responderam)
 *   partesDoEstudio(slug) → [dados de cada parte]
 *   partesDoDublador(id, esperadas) → [dados de cada parte do índice dividido]
 *   indice(id) → dados do índice ou null
 *   contagem: { borda, banco } — quantas vieram de cada lado (para o registro)
 */
function criarLeitor(db, { buscar = (...a) => fetch(...a) } = {}) {
  const contagem = { borda: 0, banco: 0 }

  async function doBanco(colecao, id) {
    if (!db) return { ok: false, dados: null }
    contagem.banco++
    try {
      const s = await db.collection(colecao).doc(String(id)).get()
      return { ok: true, dados: s.exists ? s.data() : null }
    } catch {
      return { ok: false, dados: null }
    }
  }

  async function doc(colecao, id) {
    if (documentoPublico(colecao, id)) {
      const r = await pedir(caminhoDoDocumento(colecao, id), buscar)
      if (r && r.headers.get('x-borda') === '1') {
        try {
          const existe = r.headers.get('x-existe') !== '0'
          const corpo = existe ? await r.json() : null
          contagem.borda++
          return { ok: true, dados: existe && corpo?.fields ? camposDoFirestore(corpo.fields) : null }
        } catch { /* corpo estranho: vai ao banco */ }
      }
    }
    return doBanco(colecao, id)
  }

  async function partesDoEstudio(slug) {
    const r = await pedir(caminhoDoEstudio(slug), buscar)
    if (r && r.headers.get('x-borda') === '1') {
      try {
        const corpo = await r.json()
        contagem.borda++
        return (corpo?.documents || []).map((d) => camposDoFirestore(d.fields))
      } catch { /* vai ao banco */ }
    }
    if (!db) return []
    contagem.banco++
    return db.collection('estudiosObras').doc(slug).collection('partes').get().then((q) => q.docs.map((x) => x.data())).catch(() => [])
  }

  /* as partes do índice de um dublador dividido (dubladores/{id}/partes): pela borda; sem ela, do banco */
  // esperadas: quantas partes o principal declara — a borda (1 h) com menos que isso (a lista de antes da
  // divisão) não serve: vai ao banco
  async function partesDoDublador(id, esperadas = 0) {
    if (documentoPublico('dubladores', id)) {
      const r = await pedir(caminhoDasPartesDoDublador(id), buscar)
      if (r && r.headers.get('x-borda') === '1') {
        try {
          const corpo = await r.json()
          const partes = (corpo?.documents || []).map((d) => camposDoFirestore(d.fields))
          if (partes.length >= esperadas) {
            contagem.borda++
            return partes
          }
        } catch { /* vai ao banco */ }
      }
    }
    if (!db) return []
    contagem.banco++
    return db.collection('dubladores').doc(String(id)).collection('partes').get().then((q) => q.docs.map((x) => x.data())).catch(() => [])
  }

  async function indice(id) {
    if (indicePublico(id)) {
      const r = await pedir(caminhoDoIndice(id), buscar)
      if (r) {
        try {
          const corpo = await r.json()
          if (ehRespostaDaBorda(corpo)) {
            contagem.borda++
            return corpo.existe ? corpo.dados : null
          }
        } catch { /* vai ao banco */ }
      }
    }
    return (await doBanco('indices', id)).dados
  }

  return { doc, partesDoEstudio, partesDoDublador, indice, contagem }
}

module.exports = { criarLeitor, ESPERA }
