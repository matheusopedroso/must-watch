// Corpus de importação (tests/corpus/): páginas reais + elenco do TMDB + o resultado esperado.
//
//   node --import ./tests/registrar.mjs scripts/corpusImportacao.mjs --baixar [id…]
//     baixa de novo a fonte (wiki / AniList) e o elenco do TMDB dos casos (todos, ou só os ids dados).
//     Precisa da chave do TMDB (TMDB_KEY, ou VITE_TMDB_KEY no .env.local). Não toca no banco.
//   node --import ./tests/registrar.mjs scripts/corpusImportacao.mjs --atualizar
//     refaz tests/corpus/esperado/*.json a partir do que está guardado (sem rede). Rode depois de
//     mudar a leitura ou o casamento DE PROPÓSITO, e confira o diff antes de fazer o commit.
//
// O teste (tests/corpus-importacao.test.mjs) falha quando o resultado muda sem o esperado mudar junto.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PASTA, casos, resultadoDoCaso } from '../tests/corpus/rodar.mjs'
import { ordenarElencoDaSerie } from '@/utils/elencoDaSerie'
import { papelPrincipal, personagemPtBr } from '@/utils/personagem'
import { lerTextoDaFonte } from '@/utils/lerECasar'
import { completarNomesDoElenco } from '@/utils/correspondenciaWiki'
import { fichaDosPersonagens } from '@/utils/fichaAnilist'

const args = process.argv.slice(2)
const escrever = (arquivo, dados) => {
  mkdirSync(join(PASTA, arquivo, '..'), { recursive: true })
  writeFileSync(join(PASTA, arquivo), typeof dados === 'string' ? dados : `${JSON.stringify(dados, null, 1)}\n`)
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

function chaveTmdb() {
  if (process.env.TMDB_KEY) return process.env.TMDB_KEY
  const env = join(PASTA, '..', '..', '.env.local')
  const m = existsSync(env) && readFileSync(env, 'utf8').match(/^VITE_TMDB_KEY=(.*)$/m)
  if (!m) throw new Error('sem a chave do TMDB (TMDB_KEY ou VITE_TMDB_KEY no .env.local)')
  return m[1].trim()
}

async function tmdb(caminho, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3/${caminho}`)
  url.searchParams.set('api_key', chaveTmdb())
  url.searchParams.set('language', 'pt-BR')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const r = await fetch(url)
  if (!r.ok) throw new Error(`TMDB ${caminho}: HTTP ${r.status}`)
  return r.json()
}

/* o elenco como o app monta (services/tmdb/detalhes.js → pessoaElenco), só o que o casamento usa */
async function elencoDaObra(chave) {
  const [tipo, id] = chave.split(':')
  const serie = tipo === 'serie'
  const d = await tmdb(`${serie ? 'tv' : 'movie'}/${id}`, { append_to_response: serie ? 'credits,aggregate_credits' : 'credits' })
  const cast = serie ? ordenarElencoDaSerie(d.aggregate_credits?.cast || d.credits?.cast || []) : (d.credits?.cast || [])
  return {
    tipo,
    titulo: d.title || d.name,
    temporadas: serie ? (d.seasons || []).map((s) => s.season_number).filter((n) => n > 0) : [],
    elenco: cast.slice(0, 3000).map((p) => ({ id: p.id, nome: p.name, personagem: personagemPtBr(p.character || papelPrincipal(p.roles) || null) })),
  }
}

/* os outros nomes que o app buscaria (completarNomesDoElenco → TMDB also_known_as), guardados */
async function outrosNomesDoElenco(texto, e) {
  const lido = lerTextoDaFonte(texto, { tipo: e.tipo, temporadasDetalhes: e.temporadas.map((numero) => ({ numero })) })
  const outros = {}
  await completarNomesDoElenco([...lido.linhas, ...(lido.porIdentificar || [])], e.elenco.map((p) => ({ ...p })), async (id) => {
    const p = await tmdb(`person/${id}`)
    outros[id] = [p?.name, ...(p?.also_known_as || [])].filter(Boolean)
    return outros[id]
  })
  return outros
}

async function wikitexto(pagina) {
  const url = new URL('https://dublagem.fandom.com/api.php')
  for (const [k, v] of Object.entries({ action: 'parse', page: pagina, prop: 'wikitext', redirects: '1', format: 'json' })) url.searchParams.set(k, v)
  const d = await (await fetch(url)).json()
  if (!d?.parse?.wikitext?.['*']) throw new Error(`wiki: ${pagina} sem texto`)
  return d.parse.wikitext['*']
}

const Q = `query($id:Int,$p:Int){Media(id:$id,type:ANIME){characters(page:$p,perPage:25){pageInfo{hasNextPage} edges{role node{name{full}} pt:voiceActors(language:PORTUGUESE){name{full} homeTown description} jp:voiceActors(language:JAPANESE){name{full}}}}}}`
async function personagensAnilist(id) {
  const lista = []
  for (let p = 1; p <= 60; p++) {
    await esperar(2100)
    const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: Q, variables: { id, p } }) })
    const d = (await r.json()).data.Media.characters
    // compacto: só quem tem voz em português; a descrição só no começo (é onde está "Portugal")
    for (const e of d.edges) {
      if (!e.pt?.length) continue
      lista.push({ r: e.role, c: e.node.name.full, jp: e.jp?.[0]?.name?.full || null, pt: e.pt.map((v) => ({ n: v.name.full, ...(v.homeTown ? { h: v.homeTown } : {}), ...(v.description ? { d: v.description.slice(0, 300) } : {}) })) })
    }
    if (!d.pageInfo.hasNextPage) break
  }
  return lista
}

async function baixar(caso) {
  let texto
  if (caso.origem === 'wiki') {
    texto = await wikitexto(caso.pagina)
    escrever(`fontes/${caso.id}.txt`, texto)
  } else if (caso.origem === 'anilist') {
    const lista = await personagensAnilist(caso.anilist)
    escrever(`fontes/${caso.id}.json`, lista)
    const { edgesDoCorpus } = await import('../tests/corpus/rodar.mjs')
    texto = fichaDosPersonagens(edgesDoCorpus(lista)).texto
  } else if (caso.origem === 'dublanet') {
    // a página do tópico, guardada à mão (o fórum bloqueia servidor): a mesma leitura do app
    const { fichaDoArquivoDublanet } = await import('@/utils/fichaDublanet')
    texto = fichaDoArquivoDublanet(readFileSync(join(PASTA, 'fontes', `${caso.id}.html`), 'utf8')).ficha
  } else {
    texto = readFileSync(join(PASTA, 'fontes', `${caso.id}.txt`), 'utf8') // ficha: guardada à mão
  }
  const e = await elencoDaObra(caso.chave)
  const lido = lerTextoDaFonte(texto, { tipo: e.tipo })
  const completa = caso.origem !== 'ficha' || /\{\{|\{\|/.test(texto)
  e.outrosNomes = completa ? await outrosNomesDoElenco(texto, e) : {}
  escrever(`elencos/${caso.id}.json`, e)
  console.log(`✓ ${caso.id}: ${lido.linhas.length} linhas, elenco ${e.elenco.length}, outros nomes ${Object.keys(e.outrosNomes).length}`)
}

const lista = casos()
if (args.includes('--baixar')) {
  const ids = args.filter((a) => !a.startsWith('--'))
  for (const caso of lista.filter((c) => !ids.length || ids.includes(c.id))) await baixar(caso)
}
if (args.includes('--atualizar') || args.includes('--baixar')) {
  for (const caso of lista) {
    if (!existsSync(join(PASTA, 'elencos', `${caso.id}.json`))) { console.log(`– ${caso.id}: sem elenco (rode --baixar)`); continue }
    const r = await resultadoDoCaso(caso)
    escrever(`esperado/${caso.id}.json`, r)
    console.log(`= ${caso.id}: ${r.linhas} linhas ${JSON.stringify(r.porComo)}`)
  }
}
