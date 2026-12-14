/*
 * Cópia das imagens da Dublagem Wiki para o NOSSO Storage — roda no GitHub Actions
 * (.github/workflows/fotos-wiki.yml), fora do Google Cloud.
 *
 * Por quê: o CDN da wiki (static.wikia.nocookie.net) recusa (403) o pedido de navegador que não vem
 * da própria wiki — proteção contra hotlink. No app isso aparece como a imagem bloqueada
 * (ERR_BLOCKED_BY_RESPONSE.NotSameOrigin: a página de erro não tem CORS) e a cópia pelo navegador
 * do admin falha (o navegador não deixa mandar o Referer de outro site). Daqui, o pedido leva o
 * Referer da wiki e passa (testado no runner: sem ele, 403; com ele, 200).
 *
 * O que faz (só o que ainda aponta para a wiki):
 *   1. pessoas/{id}.foto      → pessoas/{id}.webp      (até 440×660; origens.foto = 'wiki', o crédito fica)
 *   2. estudios/{id}.logo     → estudios/{id}.webp     (até 480×480, com transparência)
 *   3. a foto do personagem   → personagens/{hash}.webp (atores[ator].lista[i].imagem nas dublagens)
 *   4. leva as fotos novas para as obras e o índice (o passo 1d da rotina: functions/fotosNasDublagens.js)
 *   5. leva o papel e a foto do personagem para o índice de cada dublador (o passo 1c:
 *      functions/personagensDublados.js) — a página do dublador mostra o rosto do personagem
 * 1 e 2 são consultas pelo começo do link (só o que falta conta leitura). 3, 4 e 5 (dez/2026):
 *   - INCREMENTAIS: só as obras alteradas desde a última passada (dublagens.alteradaEm, que toda gravação de
 *     vozes marca: utils/gravacoesDublagem.js) e os dubladores delas — eram todas as dublagens e todos os
 *     dubladores (~23 mil leituras) a cada domingo, e cresce com o lote do DubLanet;
 *   - COMPLETAS com --tudo (o "Run workflow" com "tudo"), quando 1 copiou foto de pessoa (ela vai para todas as
 *     obras da pessoa), na primeira passada (sem a anterior) e a cada DIAS_DA_COMPLETA (a rede para o que mudou
 *     sem marcar alteradaEm). O estado: indices/fotosWiki { ultimaPassada, ultimaCompleta }.
 * A foto de personagem que já tem cópia no Storage (o nome é o hash do arquivo da wiki) não é baixada de novo.
 *
 *   node scripts/copiarFotosWiki.cjs [--tudo] [--simular]
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS (a conta de serviço) e do sharp instalado.
 * As partes sem banco ficam exportadas; testes em tests/copiar-fotos-wiki.test.mjs.
 */
const crypto = require('node:crypto')
const path = require('node:path')

const PREFIXO_WIKI = 'https://static.wikia.nocookie.net/'
const BUCKET = process.env.STORAGE_BUCKET || 'filmtoday-1276.firebasestorage.app'
const LIMITE_FOTO = { largura: 440, altura: 660 }
const LIMITE_LOGO = { largura: 480, altura: 480 }
// o card de "Personagens" (~180×240) e o topo da página do personagem (~260×390), o dobro em tela de
// alta densidade. Era 240×240 (quando só aparecia em bolinha de 44px) e ficava borrado nos cards.
const DIAS_DA_COMPLETA = 28
const LIMITE_PERSONAGEM = { largura: 600, altura: 800 }
const LARGURA_BAIXADA = 800 // a versão reduzida que a wiki gera (não amplia: a menor fica do tamanho dela)

const ehDaWiki = (url) => typeof url === 'string' && url.startsWith(PREFIXO_WIKI)

/* a versão reduzida que a própria wiki gera (igual a src/utils/fotoDaWiki.js → urlWikiReduzida) */
function urlWikiReduzida(url, largura = 512) {
  if (!ehDaWiki(url)) return null
  const u = new URL(url)
  const m = /^(\/[^?#]+?\.(?:jpe?g|png|webp|gif))(?:\/revision\/latest(?:\/[a-z-]+\/\d+)?)?$/i.exec(u.pathname)
  if (!m) return null
  u.pathname = `${m[1]}/revision/latest/scale-to-width-down/${largura}`
  return u.toString()
}

/* o caminho no Storage (o mesmo que o app usa: services/firebase/imagens.js) */
const caminhoPessoa = (id) => `pessoas/${encodeURIComponent(String(id))}.webp`
const caminhoEstudio = (id) => `estudios/${encodeURIComponent(String(id))}.webp`
/* a mesma imagem de personagem em várias obras vira um arquivo só: o nome é o hash do arquivo da wiki */
function caminhoPersonagem(url) {
  const u = new URL(url)
  const arquivo = u.pathname.replace(/\/revision\/.*$/, '')
  return `personagens/${crypto.createHash('sha1').update(arquivo).digest('hex').slice(0, 20)}.webp`
}

/* o link de download (o mesmo formato do getDownloadURL), com ?v= para não pegar a versão em cache */
const linkDeDownload = (bucket, caminho, token, versao = Date.now()) =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}&v=${versao}`

/*
 * As imagens de personagem que ainda são da wiki, sem repetir → Map(url → [{ docId, atorId }])
 */
function imagensDePersonagens(docsDublagens = []) {
  const mapa = new Map()
  for (const doc of docsDublagens) {
    const dados = (typeof doc.data === 'function' ? doc.data() : doc.dados) || {}
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        if (!ehDaWiki(d?.imagem)) continue
        if (!mapa.has(d.imagem)) mapa.set(d.imagem, [])
        const lugares = mapa.get(d.imagem)
        if (!lugares.some((l) => l.docId === doc.id && l.atorId === atorId)) lugares.push({ docId: doc.id, atorId })
      }
    }
  }
  return mapa
}

/* as listas que mudam com as cópias (url da wiki → link nosso) → [{ docId, atorId, lista }] */
function trocasDePersonagens(docsDublagens = [], copias = new Map()) {
  const trocas = []
  for (const doc of docsDublagens) {
    const dados = (typeof doc.data === 'function' ? doc.data() : doc.dados) || {}
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : null
      if (!lista) continue
      let mudou = false
      const nova = lista.map((d) => {
        const copia = ehDaWiki(d?.imagem) ? copias.get(d.imagem) : null
        if (!copia) return d
        mudou = true
        return { ...d, imagem: copia }
      })
      if (mudou) trocas.push({ docId: doc.id, atorId, lista: nova })
    }
  }
  return trocas
}

/* troca, em qualquer profundidade, os textos iguais a uma chave do mapa (o índice de estúdios) */
function trocarTextos(valor, mapa) {
  if (typeof valor === 'string') return mapa.get(valor) ?? valor
  if (Array.isArray(valor)) return valor.map((v) => trocarTextos(v, mapa))
  if (valor && typeof valor === 'object' && Object.getPrototypeOf(valor) === Object.prototype) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, trocarTextos(v, mapa)]))
  }
  return valor
}

/* ------------------------------------------------------------------ com banco e rede */

// como a própria página da wiki pede a imagem (sem o Referer dela, o CDN responde 403)
const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Referer: 'https://dublagem.fandom.com/',
  Accept: 'image/avif,image/webp,image/*,*/*;q=0.8',
  'Sec-Fetch-Dest': 'image',
  'Sec-Fetch-Mode': 'no-cors',
  'Sec-Fetch-Site': 'cross-site',
}

async function baixar(url) {
  let motivo = 'endereço inválido'
  for (const endereco of [urlWikiReduzida(url, LARGURA_BAIXADA), url]) {
    if (!endereco) continue
    try {
      const r = await fetch(endereco, { headers: CABECALHOS })
      if (r.ok) return Buffer.from(await r.arrayBuffer())
      motivo = `a wiki respondeu ${r.status}`
    } catch (erro) {
      motivo = erro?.message || String(erro)
    }
  }
  throw new Error(motivo)
}

async function paraWebp(sharp, bytes, limite) {
  return sharp(bytes, { animated: false })
    .rotate()
    .resize({ width: limite.largura, height: limite.altura, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer()
}

async function enviar(bucket, caminho, bytes) {
  const token = crypto.randomUUID()
  await bucket.file(caminho).save(bytes, {
    resumable: false,
    metadata: {
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000',
      metadata: { firebaseStorageDownloadTokens: token },
    },
  })
  return linkDeDownload(bucket.name, caminho, token)
}

/* a cópia que já está no Storage (o link com o token dela) ou null: não baixa da wiki de novo */
async function linkDaCopia(bucket, caminho) {
  try {
    const [meta] = await bucket.file(caminho).getMetadata()
    const token = String(meta?.metadata?.firebaseStorageDownloadTokens || '').split(',')[0]
    return token ? linkDeDownload(bucket.name, caminho, token, meta.generation || 1) : null
  } catch {
    return null // não existe
  }
}

/* baixa, reduz e guarda; null quando falha (o motivo vai para o log) */
async function copiar({ sharp, bucket, simular }, url, caminho, limite, rotulo) {
  try {
    const webp = await paraWebp(sharp, await baixar(url), limite)
    if (simular) return `simulado:${caminho}`
    return await enviar(bucket, caminho, webp)
  } catch (erro) {
    console.warn(`  ✗ ${rotulo}: ${erro?.message || erro}`)
    return null
  }
}

/* executa com no máximo `n` de uma vez (a wiki não gosta de rajada) */
async function emLotes(itens, n, fazer) {
  const fila = [...itens]
  await Promise.all(Array.from({ length: Math.min(n, fila.length) }, async () => {
    while (fila.length) await fazer(fila.shift())
  }))
}

async function principal() {
  const tudo = process.argv.includes('--tudo')
  const simular = process.argv.includes('--simular')
  // o firebase-admin vem das dependências das functions (o app não tem)
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldPath } = doFunctions('firebase-admin/firestore')
  const { getStorage } = doFunctions('firebase-admin/storage')
  const sharp = require('sharp')

  initializeApp({ credential: applicationDefault(), storageBucket: BUCKET })
  const db = getFirestore()
  const bucket = getStorage().bucket()
  const ctx = { sharp, bucket, simular }
  const resumo = { pessoas: 0, estudios: 0, personagens: 0, falhas: 0 }
  const pelaWiki = (col, campo) => db.collection(col).where(campo, '>=', PREFIXO_WIKI).where(campo, '<', `${PREFIXO_WIKI}`).get()

  // 1. fotos de pessoas
  const pessoas = await pelaWiki('pessoas', 'foto')
  console.log(`Pessoas com foto da wiki: ${pessoas.size}`)
  await emLotes(pessoas.docs, 4, async (doc) => {
    const link = await copiar(ctx, doc.get('foto'), caminhoPessoa(doc.id), LIMITE_FOTO, doc.id)
    if (!link) { resumo.falhas++; return }
    if (!simular) await doc.ref.update({ foto: link, 'origens.foto': 'wiki' })
    resumo.pessoas++
    console.log(`  ✓ ${doc.id}`)
  })

  // 2. logos de estúdio (o índice de cada estúdio é o próprio documento)
  const estudios = await pelaWiki('estudios', 'logo')
  console.log(`Estúdios com logo da wiki: ${estudios.size}`)
  const logos = new Map()
  await emLotes(estudios.docs, 4, async (doc) => {
    const antigo = doc.get('logo')
    const link = await copiar(ctx, antigo, caminhoEstudio(doc.id), LIMITE_LOGO, `estúdio ${doc.id}`)
    if (!link) { resumo.falhas++; return }
    if (!simular) await doc.ref.update({ logo: link, atualizadoEm: Date.now() })
    logos.set(antigo, link)
    resumo.estudios++
    console.log(`  ✓ estúdio ${doc.id}`)
  })
  // o índice dos estúdios (indices/estudios) leva o logo junto: troca o link lá também
  if (logos.size && !simular) {
    const ref = db.collection('indices').doc('estudios')
    await db.runTransaction(async (t) => {
      const snap = await t.get(ref)
      if (snap.exists) t.set(ref, trocarTextos(snap.data(), logos))
    })
  }

  // 3. fotos dos personagens nas dublagens: completa ou só as obras alteradas desde a última passada
  const refEstado = db.collection('indices').doc('fotosWiki')
  const estado = (await refEstado.get()).data() || {}
  const comecou = Date.now()
  const completa = tudo || resumo.pessoas > 0 || !estado.ultimaPassada || !estado.ultimaCompleta || comecou - estado.ultimaCompleta > DIAS_DA_COMPLETA * 86_400_000
  let dublagens
  let dubladoresLidos
  if (completa) {
    [dublagens, dubladoresLidos] = await Promise.all([db.collection('dublagens').get(), db.collection('dubladores').get()])
  } else {
    dublagens = await db.collection('dublagens').where('alteradaEm', '>', estado.ultimaPassada).get()
    const { chaveDoDublador } = require('../functions/indices.js')
    const ids = [...new Set(dublagens.docs.flatMap((doc) => Object.values(doc.get('atores') || {})
      .flatMap((v) => (Array.isArray(v?.lista) ? v.lista : []).map((d) => chaveDoDublador(d)).filter(Boolean))))]
    const docs = []
    for (let i = 0; i < ids.length; i += 300) {
      for (const d of await db.getAll(...ids.slice(i, i + 300).map((id) => db.collection('dubladores').doc(String(id))))) if (d.exists) docs.push(d)
    }
    dubladoresLidos = { docs, size: docs.length }
  }
  resumo.passada = completa ? 'completa' : 'incremental'
  console.log(`Passada ${resumo.passada}: ${dublagens.size} obras, ${dubladoresLidos.size} dubladores${completa ? '' : ` (alteradas desde ${new Date(estado.ultimaPassada).toISOString()})`}`)
  // o índice dos dubladores na forma de sempre (a compactação de domingo encurta) e inteiro (com as partes de
  // quem é dividido: functions/indiceDublador.js); partesDe leva cada gravação para onde a entrada mora
  const { docsExpandidos, comPartes } = require('../functions/indiceDublador.js')
  const dubladores = { docs: docsExpandidos(await comPartes(db, dubladoresLidos.docs)), size: dubladoresLidos.size }
  const partesDe = require('../functions/gerado/dublagem.cjs').partesDosDocs(dubladores.docs)
  const imagens = imagensDePersonagens(dublagens.docs)
  console.log(`Imagens de personagem da wiki: ${imagens.size}`)
  const copias = new Map()
  resumo.jaCopiadas = 0
  await emLotes([...imagens.keys()], 4, async (url) => {
    const caminho = caminhoPersonagem(url)
    // já copiada antes (outra obra, ou a lista voltou a ter o link da wiki): usa a cópia, sem ir à wiki
    const existente = simular ? null : await linkDaCopia(bucket, caminho)
    if (existente) { copias.set(url, existente); resumo.jaCopiadas++; return }
    const link = await copiar(ctx, url, caminho, LIMITE_PERSONAGEM, `personagem ${url.slice(PREFIXO_WIKI.length, PREFIXO_WIKI.length + 80)}`)
    if (link) copias.set(url, link)
    else resumo.falhas++
  })
  resumo.personagens = copias.size
  console.log(`Fotos de personagem: ${copias.size} (${resumo.jaCopiadas} já estavam no Storage)`)
  const trocas = trocasDePersonagens(dublagens.docs, copias)
  if (trocas.length && !simular) {
    const escritor = db.bulkWriter()
    const porObra = new Map()
    for (const t of trocas) porObra.set(t.docId, [...(porObra.get(t.docId) || []), t])
    for (const [docId, lista] of porObra) {
      const pares = lista.flatMap((t) => [new FieldPath('atores', String(t.atorId), 'lista'), t.lista])
      escritor.update(db.collection('dublagens').doc(docId), ...pares).catch(() => { resumo.falhas++ })
    }
    await escritor.close()
  }
  console.log(`Listas com a foto do personagem trocada: ${trocas.length}`)

  // 4. as fotos novas das pessoas nas obras e no índice (a lista já com as imagens de personagem trocadas)
  const { lerFotosLocais, correcoesDeFotos, gravarFotos } = require(path.join(__dirname, '..', 'functions', 'fotosNasDublagens.js'))
  const listasNovas = new Map(trocas.map((t) => [`${t.docId}|${t.atorId}`, t.lista]))
  const docsAtuais = dublagens.docs.map((doc) => {
    const dados = { ...(doc.data() || {}) }
    const atores = { ...(dados.atores || {}) }
    for (const atorId of Object.keys(atores)) {
      const nova = listasNovas.get(`${doc.id}|${atorId}`)
      if (nova) atores[atorId] = { ...atores[atorId], lista: nova }
    }
    return { id: doc.id, dados: { ...dados, atores } }
  })
  const { fotos } = await lerFotosLocais(db, docsAtuais, dubladores.docs)
  const fotosNasObras = correcoesDeFotos(docsAtuais, dubladores.docs, fotos)
  console.log(`Fotos nas obras: ${fotosNasObras.obras.length} listas, ${fotosNasObras.indices.length} índices`)
  if (!simular && (fotosNasObras.obras.length || fotosNasObras.indices.length)) {
    resumo.falhas += (await gravarFotos(db, fotosNasObras)).falhas
  }
  // 5. o papel e a foto do personagem no índice do dublador (com as imagens já trocadas pelas cópias)
  const { correcoesDePersonagens, gravarPersonagens } = require(path.join(__dirname, '..', 'functions', 'personagensDublados.js'))
  const personagens = correcoesDePersonagens(dubladores.docs, docsAtuais)
  console.log(`Personagens no índice dos dubladores: ${personagens.length} entradas`)
  if (!simular && personagens.length) resumo.falhas += (await gravarPersonagens(db, personagens, partesDe)).falhas
  resumo.indicePersonagens = personagens.length
  if (!simular) await refEstado.set({ ultimaPassada: comecou, ...(completa ? { ultimaCompleta: comecou } : {}), obras: dublagens.size }, { merge: true })
  console.log('Resumo:', JSON.stringify(resumo))
  return resumo
}

if (require.main === module) {
  principal().then(
    // imagem que a wiki apagou falha toda semana: fica no log, sem deixar o workflow vermelho
    () => { process.exitCode = 0 },
    (erro) => { console.error(erro); process.exitCode = 1 },
  )
}

module.exports = {
  ehDaWiki, urlWikiReduzida, caminhoPessoa, caminhoEstudio, caminhoPersonagem, linkDeDownload, imagensDePersonagens, trocasDePersonagens, trocarTextos,
  // para scripts/refazerFotosPersonagens.mjs
  baixar, paraWebp, LIMITE_PERSONAGEM, linkDaCopia, DIAS_DA_COMPLETA,
}
