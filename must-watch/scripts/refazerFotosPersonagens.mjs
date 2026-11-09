/*
 * Recópia das fotos de personagem em boa qualidade (GitHub Actions, .github/workflows/fotos-wiki.yml,
 * "Run workflow" com "Refazer as fotos de personagem").
 *
 * As primeiras cópias (09/11/2026) saíram em 240×240 e ficavam borradas nos cards. O link original
 * da wiki não ficou guardado, mas o nome do arquivo no Storage é o hash do arquivo da wiki
 * (copiarFotosWiki.cjs → caminhoPersonagem): relendo a ficha de cada obra que tem essas fotos, o
 * original é reencontrado, baixado de novo e gravado NO MESMO ARQUIVO, com o mesmo token — o link
 * não muda, então nenhuma obra nem índice é regravado.
 * Custo: lê as obras (1 leitura cada, sem gravar nada no Firestore); na wiki, 1 consulta por obra
 * com essas fotos (+1 a cada 50 imagens) e o download de cada imagem uma vez.
 *
 *   node --import ./tests/registrar.mjs scripts/refazerFotosPersonagens.mjs [--simular]
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS e do sharp (NODE_PATH).
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { interpretarWikitexto } from '../src/services/dublagemWiki/interpretar.js'
import { casarPelasVozes } from '../src/utils/fichaNaObra.js'
import { arquivosDasLinhas } from '../src/utils/personagemDublado.js'
import { tituloDaPaginaWiki } from '../src/utils/fontes.js'
import { paraComparar } from '../src/utils/texto.js'

const require = createRequire(import.meta.url)
const { baixar, paraWebp, caminhoPersonagem, LIMITE_PERSONAGEM } = require('./copiarFotosWiki.cjs')

const API = 'https://dublagem.fandom.com/api.php'
const CABECALHOS = { 'user-agent': 'MustWatch/1.0 (+https://mustwatch.com.br; contato@mustwatch.com.br)', accept: 'application/json' }
const BUCKET = process.env.STORAGE_BUCKET || 'filmtoday-1276.firebasestorage.app'
const SIMULAR = process.argv.includes('--simular')
const PAUSA = 300
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

async function wiki(params) {
  const url = new URL(API)
  for (const [k, v] of Object.entries({ ...params, format: 'json' })) url.searchParams.set(k, v)
  const r = await fetch(url, { headers: CABECALHOS })
  if (!r.ok) throw new Error(`a wiki respondeu ${r.status}`)
  return r.json()
}

/* a foto do Storage → { caminho, token } (null se não é uma cópia de personagem) */
function daCopia(imagem) {
  const m = /\/o\/(personagens%2F[^?]+)\?[^#]*\btoken=([^&]+)/.exec(String(imagem || ''))
  return m ? { caminho: decodeURIComponent(m[1]), token: m[2] } : null
}

async function urlsDasImagens(arquivos = []) {
  const nomes = [...new Set(arquivos.map((a) => String(a || '').replace(/^(Arquivo|File|Imagem|Image):/i, '').trim()).filter(Boolean))]
  const urls = new Map()
  for (let i = 0; i < nomes.length; i += 50) {
    const lote = nomes.slice(i, i + 50)
    const dados = await wiki({ action: 'query', titles: lote.map((n) => `File:${n}`).join('|'), prop: 'imageinfo', iiprop: 'url' })
    const normalizados = new Map((dados?.query?.normalized || []).map((n) => [n.to, n.from]))
    for (const pagina of Object.values(dados?.query?.pages || {})) {
      const url = pagina?.imageinfo?.[0]?.url
      if (!url) continue
      const original = (normalizados.get(pagina.title) || pagina.title || '').replace(/^[^:]+:/, '')
      const achado = lote.find((n) => n === original || n.replace(/_/g, ' ') === original.replace(/_/g, ' '))
      if (achado) urls.set(achado, url)
    }
  }
  return urls
}

async function principal() {
  const doFunctions = createRequire(fileURLToPath(new URL('../functions/package.json', import.meta.url)))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldPath } = doFunctions('firebase-admin/firestore')
  const { getStorage } = doFunctions('firebase-admin/storage')
  const sharp = require('sharp')
  initializeApp({ credential: applicationDefault(), storageBucket: BUCKET })
  const db = getFirestore()
  const bucket = getStorage().bucket()

  // as obras com fotos de personagem já copiadas (e a página da wiki ligada)
  const obras = []
  let depoisDe = ''
  let lidas = 0
  for (;;) {
    let q = db.collection('dublagens').orderBy(FieldPath.documentId()).select('fonte', 'atores').limit(500)
    if (depoisDe) q = q.startAfter(depoisDe)
    const snap = await q.get()
    if (!snap.size) break
    lidas += snap.size
    for (const doc of snap.docs) {
      const dados = doc.data()
      const temCopia = Object.values(dados.atores || {}).some((v) => (v?.lista || []).some((d) => daCopia(d?.imagem)))
      const url = String(dados?.fonte?.url || '')
      if (temCopia && /dublagem\.(fandom|wikia)\.com/i.test(url)) obras.push({ id: doc.id, dados, pagina: dados.fonte.titulo || tituloDaPaginaWiki(url) })
    }
    depoisDe = snap.docs[snap.size - 1].id
  }
  console.log(`${lidas} obras lidas; ${obras.length} com fotos de personagem a refazer`)

  const feitos = new Set()
  const resumo = { obras: 0, refeitas: 0, falhas: 0, semOriginal: 0 }
  for (const obra of obras) {
    resumo.obras++
    try {
      const lida = await wiki({ action: 'parse', page: obra.pagina, prop: 'wikitext', redirects: '1' })
      const casadas = casarPelasVozes(interpretarWikitexto(lida?.parse?.wikitext?.['*'] || '').linhas, obra.dados.atores)
      const urls = await urlsDasImagens(arquivosDasLinhas(casadas))
      for (const { linha, ator } of casadas) {
        const lista = obra.dados.atores?.[ator.id]?.lista || []
        for (const d of linha.dubladores || []) {
          const url = urls.get(d.imagemArquivo)
          if (!url) continue
          const caminho = caminhoPersonagem(url)
          if (feitos.has(caminho)) continue
          // o dublador desta linha, gravado na obra com a cópia deste mesmo arquivo
          const gravado = lista.find((x) => paraComparar(x.nome) === paraComparar(d.nome))
          const copia = daCopia(gravado?.imagem)
          if (!copia || copia.caminho !== caminho) continue
          feitos.add(caminho)
          try {
            const webp = await paraWebp(sharp, await baixar(url), LIMITE_PERSONAGEM)
            if (!SIMULAR) {
              await bucket.file(caminho).save(webp, {
                resumable: false,
                metadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: copia.token } },
              })
            }
            resumo.refeitas++
          } catch (erro) {
            resumo.falhas++
            console.warn(`  ✗ ${caminho}: ${erro?.message || erro}`)
          }
        }
      }
    } catch (erro) {
      resumo.falhas++
      console.warn(`  ✗ ${obra.id}: ${erro?.message || erro}`)
    }
    if (resumo.obras % 50 === 0) console.log(`  … ${resumo.obras}/${obras.length} obras, ${resumo.refeitas} fotos refeitas`)
    await dormir(PAUSA)
  }
  console.log('Resumo:', JSON.stringify(resumo))
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
