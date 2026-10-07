/*
 * Índices gerados no servidor pela reconstrução semanal (domingo) e pelo script:
 *   indices/dubladoresBusca  Busca e tela /dubladores, a partir de dubladores/ — a mesma leitura
 *                            da reconstrução dos estúdios, sem custo extra (antes: botão no admin)
 *   indices/cobertura        números da base de dublagem, a partir de dublagens/ (1 leitura por
 *                            obra, uma vez por semana — antes, a cada clique no admin)
 *
 * O formato do índice da Busca é o mesmo de src/utils/indiceBusca.js e a lista o mesmo de
 * listaDeDubladores (src/services/firebase/pessoas.js) — tests/indices-servidor.test.mjs
 * confere que os dois lados geram exatamente o mesmo resultado.
 */

/* ---------- lista resumida (igual a listaDeDubladores do app) ---------- */
function listaDeDubladores(docs = []) {
  const lista = []
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const nome = String(dados.nome || '').trim()
    if (!nome) continue
    const entradas = dados.obras && typeof dados.obras === 'object' ? Object.values(dados.obras) : []
    const chaves = new Set()
    const titulos = []
    const estudios = new Set()
    let foto = null
    for (const e of entradas) {
      if (!e?.chave || chaves.has(e.chave)) continue
      chaves.add(e.chave)
      if (e.titulo && titulos.length < 3) titulos.push(String(e.titulo).slice(0, 80))
      if (e.estudio && estudios.size < 3) estudios.add(String(e.estudio).slice(0, 60))
      if (!foto && e.dubladorFoto) foto = String(e.dubladorFoto)
    }
    lista.push({ id: d.id, nome: nome.slice(0, 120), foto, obras: chaves.size, titulos, estudios: [...estudios] })
  }
  return lista
}

/* ---------- índice compacto da Busca (igual a src/utils/indiceBusca.js) ---------- */
const MAX_ESTUDIOS = 2
const MAX_TITULOS = 2
const MAX_TITULO = 40

function compactarFoto(foto) {
  const m = /^\/([A-Za-z0-9_-]+)\.jpg$/.exec(String(foto || ''))
  return m ? m[1] : foto || null
}
function cortar(texto, max) {
  const t = String(texto || '').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}
function montarIndiceBusca(lista = []) {
  const pessoas = {}
  for (const d of lista) {
    if (!d?.id || !d?.nome) continue
    pessoas[d.id] = [
      String(d.nome).slice(0, 120),
      compactarFoto(d.foto),
      Number(d.obras) || 0,
      (d.estudios || []).filter(Boolean).slice(0, MAX_ESTUDIOS).map((e) => cortar(e, 60)),
      (d.titulos || []).filter(Boolean).slice(0, MAX_TITULOS).map((t) => cortar(t, MAX_TITULO)),
    ]
  }
  return pessoas
}

/* ---------- cobertura da base (igual à antiga coberturaDublagemFirebase do app) ---------- */
// id de quem dubla numa lista: TMDB, id local ("mw-nome") ou derivado do nome
const slugPessoa = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)
const idValido = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
function chaveDoDublador(d) {
  if (idValido(d?.id)) return String(idValido(d.id))
  if (d?.local) return d.local
  const slug = slugPessoa(d?.nome)
  return slug ? `mw-${slug}` : null
}

/*
 * A partir de dublagens/ (a fonte de verdade; tem a origem de todos os vínculos e a fonte
 * da obra): { obras, filmes, series, obrasWiki, vinculos, comEstudio, porOrigem, dubladores }
 */
function calcularCobertura(docsDublagens = []) {
  const r = { obras: 0, filmes: 0, series: 0, obrasWiki: 0, vinculos: 0, comEstudio: 0, porOrigem: { manual: 0, ficha: 0, sugestao: 0, wiki: 0, sem: 0 } }
  const pessoas = new Set()
  for (const d of docsDublagens) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    let temVinculo = false
    for (const valor of Object.values(dados.atores || {})) {
      for (const x of Array.isArray(valor?.lista) ? valor.lista : []) {
        temVinculo = true
        r.vinculos++
        if (x?.estudio) r.comEstudio++
        r.porOrigem[x?.origem && r.porOrigem[x.origem] !== undefined ? x.origem : 'sem']++
        const id = chaveDoDublador(x)
        if (id) pessoas.add(id)
      }
    }
    if (!temVinculo) continue
    r.obras++
    if (/fandom\.com|wikia/i.test(String(dados.fonte?.url || ''))) r.obrasWiki++
    if (String(dados.chave || d.id).startsWith('serie')) r.series++
    else r.filmes++
  }
  r.dubladores = pessoas.size
  return r
}

/* ---------- gravação (servidor) ---------- */
// índice da Busca a partir dos dubladores já lidos (sem leitura extra)
async function gravarIndiceBusca(db, docsDubladores, agora = Date.now()) {
  const lista = listaDeDubladores(docsDubladores)
  const dados = JSON.stringify(montarIndiceBusca(lista))
  await db.collection('indices').doc('dubladoresBusca').set({ versao: 2, dados, atualizadoEm: agora })
  return { busca: lista.length, buscaBytes: Buffer.byteLength(dados) }
}

// cobertura: lê dublagens/ (1 leitura por obra; só na reconstrução semanal ou no script)
async function gravarCobertura(db, agora = Date.now()) {
  const dublagens = await db.collection('dublagens').get()
  const cobertura = { ...calcularCobertura(dublagens.docs), atualizadoEm: agora }
  await db.collection('indices').doc('cobertura').set(cobertura)
  return cobertura
}

module.exports = { listaDeDubladores, compactarFoto, montarIndiceBusca, chaveDoDublador, calcularCobertura, gravarIndiceBusca, gravarCobertura }
