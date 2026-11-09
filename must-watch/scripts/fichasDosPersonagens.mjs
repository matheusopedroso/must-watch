/*
 * "Nomes e fotos dos personagens" no servidor (GitHub Actions, .github/workflows/fotos-wiki.yml):
 * relê a ficha da Dublagem Wiki de cada obra já importada e completa, em cada dublador já gravado,
 * a FOTO do personagem e o PAPEL de quem fez outro personagem do mesmo ator — o que as importações
 * antigas não guardavam. Ninguém entra nem sai. O mesmo que a ferramenta do Admin faz, sem ninguém
 * precisar deixar uma aba aberta por horas (os nomes brasileiros continuam na ferramenta do Admin:
 * precisam do elenco do TMDB).
 *
 * Em PARTES: cada execução faz até --limite obras (padrão 1200) e guarda onde parou em
 * indices/passadaFichas (1 leitura + 1 gravação por execução). Acabou, as próximas só confirmam
 * isso; --recomecar volta ao começo.
 * Custo no Firestore: 1 leitura por obra lida e 1 gravação por obra que ganhou algo — bem dentro da
 * cota grátis do dia. Na wiki: 1 consulta por obra (+1 a cada 50 imagens), com pausa entre elas.
 *
 *   node --import ./tests/registrar.mjs scripts/fichasDosPersonagens.mjs [--limite 1200] [--simular] [--recomecar]
 * (o --import ensina o Node a achar o "@/" dos arquivos de src/, como nos testes)
 * Precisa de GOOGLE_APPLICATION_CREDENTIALS. Regras: utils/fichaNaObra.js e utils/personagemDublado.js.
 */
import { createRequire } from 'node:module'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { interpretarWikitexto } from '../src/services/dublagemWiki/interpretar.js'
import { casarPelasVozes } from '../src/utils/fichaNaObra.js'
import { arquivosDasLinhas, completarDaFicha } from '../src/utils/personagemDublado.js'
import { tituloDaPaginaWiki } from '../src/utils/fontes.js'

const API = 'https://dublagem.fandom.com/api.php'
const CABECALHOS = { 'user-agent': 'MustWatch/1.0 (+https://mustwatch.com.br; contato@mustwatch.com.br)', accept: 'application/json' }
const PAUSA = 400 // ms entre obras: não sobrecarrega a wiki
const POR_LEITURA = 100

const args = process.argv.slice(2)
const valorDe = (nome, padrao) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : padrao }
const LIMITE = Math.max(1, Number(valorDe('--limite', 1200)) || 1200)
const SIMULAR = args.includes('--simular')
const RECOMECAR = args.includes('--recomecar')
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

async function wiki(params, tentativas = 3) {
  const url = new URL(API)
  for (const [k, v] of Object.entries({ ...params, format: 'json' })) url.searchParams.set(k, v)
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: CABECALHOS })
    if (r.ok) return r.json()
    if (i >= tentativas || r.status < 500) throw new Error(`a wiki respondeu ${r.status}`)
    await dormir(2000 * i)
  }
}

/* a página da wiki ligada à obra (o mesmo de services/nomesPersonagens.js → paginaDaObra) */
function paginaDaObra(dados) {
  const url = String(dados?.fonte?.url || '')
  if (!/dublagem\.(fandom|wikia)\.com/i.test(url)) return ''
  const temDublador = Object.values(dados?.atores || {}).some((v) => Array.isArray(v?.lista) && v.lista.length)
  return temDublador ? (dados.fonte.titulo || tituloDaPaginaWiki(url) || '') : ''
}

/* arquivos da wiki → endereços (o mesmo de services/dublagemWiki/api.js → urlsDasImagensWiki) */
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

/* uma obra: → { fotos, papeis, listas } (nada a gravar: listas vazio) */
async function completarObra(dados) {
  const pagina = paginaDaObra(dados)
  if (!pagina) return null
  const lida = await wiki({ action: 'parse', page: pagina, prop: 'wikitext', redirects: '1' })
  const texto = lida?.parse?.wikitext?.['*'] || ''
  if (!texto) return { fotos: 0, papeis: 0, listas: {} }
  const casadas = casarPelasVozes(interpretarWikitexto(texto).linhas, dados.atores)
  const semFoto = Object.values(dados.atores || {}).some((v) => (v?.lista || []).some((d) => !d?.imagem))
  const arquivos = semFoto ? arquivosDasLinhas(casadas) : []
  const urls = arquivos.length ? await urlsDasImagens(arquivos) : new Map()
  return completarDaFicha(casadas, dados.atores, urls)
}

async function principal() {
  const doFunctions = createRequire(fileURLToPath(new URL('../functions/package.json', import.meta.url)))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldPath, FieldValue } = doFunctions('firebase-admin/firestore')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()

  const refEstado = db.collection('indices').doc('passadaFichas')
  const zerado = { depoisDe: '', acabou: false, totais: { obras: 0, completadas: 0, fotos: 0, papeis: 0, erros: 0 } }
  const lido = RECOMECAR ? null : (await refEstado.get()).data()
  const estado = { ...zerado, ...(lido || {}), totais: { ...zerado.totais, ...(lido?.totais || {}) } }
  if (estado.acabou) {
    console.log(`A passada já acabou (${estado.totais.obras} obras; ${estado.totais.fotos} fotos e ${estado.totais.papeis} papéis). --recomecar para refazer.`)
    return { fotos: 0, papeis: 0 }
  }

  const desta = { obras: 0, completadas: 0, fotos: 0, papeis: 0, erros: 0 }
  let errosSeguidos = 0
  let parar = false
  while (desta.obras < LIMITE && !estado.acabou && !parar) {
    let consulta = db.collection('dublagens').orderBy(FieldPath.documentId()).select('fonte', 'atores').limit(POR_LEITURA)
    if (estado.depoisDe) consulta = consulta.startAfter(estado.depoisDe)
    const snap = await consulta.get()
    if (!snap.size) { estado.acabou = true; break }
    for (const doc of snap.docs) {
      if (desta.obras >= LIMITE) break
      estado.depoisDe = doc.id
      desta.obras++
      try {
        const r = await completarObra(doc.data())
        if (!r) continue // sem página da wiki ligada
        errosSeguidos = 0
        const ids = Object.keys(r.listas)
        if (ids.length) {
          if (!SIMULAR) {
            const pares = ids.flatMap((id) => [new FieldPath('atores', id, 'lista'), r.listas[id]])
            await doc.ref.update(...pares)
          }
          desta.completadas++
          desta.fotos += r.fotos
          desta.papeis += r.papeis
          console.log(`  ✓ ${doc.id}: ${r.fotos} fotos, ${r.papeis} papéis`)
        }
        await dormir(PAUSA)
      } catch (erro) {
        desta.erros++
        console.warn(`  ✗ ${doc.id}: ${erro?.message || erro}`)
        if (++errosSeguidos >= 10) {
          console.warn('10 erros seguidos: parando (a wiki pode estar fora). A próxima execução continua daqui.')
          parar = true
          break
        }
        await dormir(3000)
      }
    }
    // a última leitura veio incompleta e foi toda feita: não há mais obras
    if (!parar && snap.size < POR_LEITURA && estado.depoisDe === snap.docs[snap.size - 1].id) estado.acabou = true
  }

  for (const k of Object.keys(desta)) estado.totais[k] = (estado.totais[k] || 0) + desta[k]
  console.log(`Desta vez: ${JSON.stringify(desta)} · no total: ${JSON.stringify(estado.totais)} · ${estado.acabou ? 'ACABOU' : `parou em ${estado.depoisDe}`}`)
  if (!SIMULAR) await refEstado.set({ ...estado, atualizadoEm: FieldValue.serverTimestamp() })
  return desta
}

principal().then(
  (r) => {
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `fotos=${r.fotos || 0}\npapeis=${r.papeis || 0}\n`)
  },
  (erro) => { console.error(erro); process.exitCode = 1 },
)
