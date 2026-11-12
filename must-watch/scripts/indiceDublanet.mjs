/*
 * O índice dos tópicos da Dublapédia do DubLanet (utils/indiceDublanet.js), pelo GitHub Actions
 * (.github/workflows/dublanet.yml): lê a versão simplificada das listas do fórum (40 tópicos por
 * página, os com resposta mais recente primeiro) e grava indices/dublanet + indices/dublanet-N.
 *   --completo   todas as páginas de todas as seções (~660 páginas, ~10 min com a pausa)
 *   (padrão)     só as primeiras PAGINAS_SEMANA de cada seção: os tópicos novos e os atualizados,
 *                juntados ao índice guardado
 *   --simular    não grava
 * Custo no Firestore: 1 leitura por parte guardada + 1 gravação por parte (2 ou 3).
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS.
 *   node --import ./tests/registrar.mjs scripts/indiceDublanet.mjs [--completo] [--simular]
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORUNS_DUBLANET, paginasDoForum, topicosDaPagina, partesDoIndice, entradasDoIndice, juntarEntradas } from '@/utils/indiceDublanet'

const BASE = 'https://www.dublanet.com.br/comunidade/archive/index.php'
const PAUSA = 700 // ms entre páginas: não pesar no fórum
const PAGINAS_SEMANA = 8
const completo = process.argv.includes('--completo')
const simular = process.argv.includes('--simular')
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

async function pagina(forum, n) {
  const url = n > 1 ? `${BASE}?forum-${forum}-${n}.html` : `${BASE}?forum-${forum}.html`
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'MustWatch/1.0 (+https://mustwatch.com.br)' }, signal: AbortSignal.timeout(20_000) })
      if (r.ok) return await r.text()
      console.warn(`  ${url}: ${r.status}`)
    } catch (erro) {
      console.warn(`  ${url}: ${erro.message}`)
    }
    await dormir(3000 * tentativa)
  }
  return ''
}

async function lerForum(forum) {
  const primeira = await pagina(forum, 1)
  const total = paginasDoForum(primeira, forum)
  const ate = completo ? total : Math.min(total, PAGINAS_SEMANA)
  const entradas = topicosDaPagina(primeira).map((t) => [t.tid, t.titulo, Number(forum)])
  for (let n = 2; n <= ate; n++) {
    await dormir(PAUSA)
    entradas.push(...topicosDaPagina(await pagina(forum, n)).map((t) => [t.tid, t.titulo, Number(forum)]))
  }
  console.log(`seção ${forum}: ${ate} de ${total} páginas, ${entradas.length} tópicos`)
  return entradas
}

async function principal() {
  const lidas = []
  const vazias = []
  for (const forum of Object.keys(FORUNS_DUBLANET)) {
    const doForum = await lerForum(forum)
    if (!doForum.length) vazias.push(forum)
    lidas.push(...doForum)
  }
  // o fórum fora do ar não pode apagar o índice guardado
  if (vazias.length) throw new Error(`Seções sem nenhum tópico lido (${vazias.join(', ')}): o DubLanet não respondeu. Nada gravado.`)
  if (simular) {
    const partes = partesDoIndice(juntarEntradas([], lidas))
    console.log(`${lidas.length} tópicos lidos, ${partes.length} partes — simulação, nada gravado. Exemplos:`, lidas.slice(0, 5))
    return
  }

  const doFunctions = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const indices = db.collection('indices')

  // semanal: junta com o guardado (as páginas lidas trazem só os tópicos mexidos recentemente)
  const meta = (await indices.doc('dublanet').get()).data() || {}
  let guardadas = []
  if (!completo && meta.partes) {
    const docs = await Promise.all(Array.from({ length: meta.partes }, (_, i) => indices.doc(`dublanet-${i}`).get()))
    guardadas = entradasDoIndice(docs.map((d) => d.data()))
  }
  const entradas = completo ? juntarEntradas([], lidas) : juntarEntradas(guardadas, lidas)
  const partes = partesDoIndice(entradas)
  console.log(`${entradas.length} tópicos no índice (${lidas.length} lidos agora), ${partes.length} partes`)

  const lote = db.batch()
  partes.forEach((p, i) => lote.set(indices.doc(`dublanet-${i}`), p))
  for (let i = partes.length; i < (meta.partes || 0); i++) lote.delete(indices.doc(`dublanet-${i}`))
  lote.set(indices.doc('dublanet'), { versao: 1, partes: partes.length, total: entradas.length, atualizadoEm: FieldValue.serverTimestamp(), completoEm: completo ? Date.now() : (meta.completoEm || null) })
  await lote.commit()
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
