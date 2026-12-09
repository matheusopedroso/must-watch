// Teste da Jikan (API pública que lê o MyAnimeList) a partir de um servidor — não grava nada.
//
// Mede, para a amostra de 18 animes do app:
//   1. se a Jikan responde de um datacenter (status, tempo, 429);
//   2. se os personagens com voz "Portuguese (BR)" batem com o que a página do MAL mostrou
//      no teste de 09/12/2026 (ESPERADO: personagens com voz BR por anime);
//   3. se a busca por título + ano acha o anime certo (a ligação TMDB → MAL, que não existe pronta).
//
// Ritmo: 1 pedido a cada 1,2 s (o limite da Jikan é 3/s e 60/min); um 429 espera 3 s e tenta de novo.
// Uso: node scripts/testarJikan.mjs   (o resumo vai para o $GITHUB_STEP_SUMMARY quando existir)

import { appendFileSync } from 'node:fs'

const BASE = 'https://api.jikan.moe/v4'
const INTERVALO = 1200
const IDIOMA = 'Portuguese (BR)'

// tmdb, mal, título para a busca, ano, personagens com voz BR vistos na página do MAL
const AMOSTRA = [
  [46260, 20, 'Naruto', 2002, 221],
  [1429, 16498, 'Shingeki no Kyojin', 2013, 63],
  [85937, 38000, 'Kimetsu no Yaiba', 2019, 76],
  [12971, 813, 'Dragon Ball Z', 1989, 154],
  [37854, 21, 'One Piece', 1999, 889],
  [13916, 1535, 'Death Note', 2006, 59],
  [95479, 40748, 'Jujutsu Kaisen', 2020, 50],
  [31911, 5114, 'Fullmetal Alchemist: Brotherhood', 2009, 95],
  [65930, 31964, 'Boku no Hero Academia', 2016, 48],
  [120089, 50265, 'Spy x Family', 2022, 53],
  [30991, 1, 'Cowboy Bebop', 1998, 102],
  [114410, 44511, 'Chainsaw Man', 2022, 43],
  [46298, 11061, 'Hunter x Hunter', 2011, 193],
  [86031, 38691, 'Dr. Stone', 2019, 47],
  [67075, 32182, 'Mob Psycho 100', 2016, 62],
  [12609, 223, 'Dragon Ball', 1986, 122],
  [31910, 1735, 'Naruto: Shippuuden', 2007, 429],
  [37863, 121, 'Yu Yu Hakusho', 1992, 76]
]

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
let ultimo = 0
const stats = { pedidos: 0, erros: 0, limite429: 0, tempos: [] }

async function pedir(caminho) {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const falta = ultimo + INTERVALO - Date.now()
    if (falta > 0) await esperar(falta)
    ultimo = Date.now()
    const inicio = Date.now()
    let res
    try {
      res = await fetch(BASE + caminho, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
    } catch (e) {
      stats.erros++
      console.log(`  ✗ ${caminho}: ${e.message}${e.cause ? ' — ' + (e.cause.code || '') + ' ' + (e.cause.message || '') : ''}`)
      if (stats.erros >= 6 && stats.pedidos === 0) throw new Error('Jikan inalcançável — parando', { cause: e })
      continue
    }
    stats.pedidos++
    stats.tempos.push(Date.now() - inicio)
    if (res.status === 429) {
      stats.limite429++
      await esperar(3000)
      continue
    }
    if (!res.ok) {
      stats.erros++
      console.log(`  ✗ ${caminho}: HTTP ${res.status}`)
      if (res.status >= 500) continue
      return null
    }
    return res.json()
  }
  return null
}

const linhas = []
let somaJikan = 0
let somaMal = 0
let buscasCertas = 0
let buscasPrimeiro = 0

for (const [tmdb, mal, titulo, ano, esperado] of AMOSTRA) {
  const ch = await pedir(`/anime/${mal}/characters`)
  const comBr = ch?.data?.filter((c) => c.voice_actors?.some((v) => v.language === IDIOMA)) ?? null
  const principais = comBr?.filter((c) => c.role === 'Main').length ?? null
  const vozes = comBr ? new Set(comBr.flatMap((c) => c.voice_actors.filter((v) => v.language === IDIOMA).map((v) => v.person.mal_id))).size : null

  const busca = await pedir(`/anime?q=${encodeURIComponent(titulo)}&limit=10`)
  const achados = busca?.data ?? []
  const doAno = achados.filter((a) => a.aired?.prop?.from?.year === ano && ['TV', 'TV Special'].includes(a.type))
  const posicao = achados.findIndex((a) => a.mal_id === mal)
  const certoNoAno = doAno[0]?.mal_id === mal
  if (certoNoAno) buscasCertas++
  if (posicao === 0) buscasPrimeiro++

  if (comBr) {
    somaJikan += comBr.length
    somaMal += esperado
  }
  linhas.push(
    `| ${tmdb} | ${titulo} | ${ch ? ch.data.length : '✗'} | ${comBr ? comBr.length : '✗'} | ${esperado} | ${principais ?? '✗'} | ${vozes ?? '✗'} | ${posicao < 0 ? 'não veio' : posicao + 1 + 'º'} | ${certoNoAno ? '✓' : '✗ ' + (doAno[0]?.mal_id ?? '—')} |`
  )
  console.log(linhas.at(-1))
}

const t = stats.tempos.slice().sort((a, b) => a - b)
const mediana = t[Math.floor(t.length / 2)] ?? 0
const resumo = [
  '## Teste da Jikan (MyAnimeList) — só leitura',
  '',
  `- Pedidos: **${stats.pedidos}** · erros: **${stats.erros}** · 429 (limite): **${stats.limite429}**`,
  `- Tempo por pedido: mediana **${mediana} ms**, máximo **${t.at(-1) ?? 0} ms**`,
  `- Personagens com voz BR: Jikan **${somaJikan}** × página do MAL **${somaMal}**`,
  `- Busca por título: o anime certo veio em 1º em **${buscasPrimeiro}/${AMOSTRA.length}**; filtrando por ano e tipo TV, certo em **${buscasCertas}/${AMOSTRA.length}**`,
  '',
  '| TMDB | Título | Personagens | Com voz BR | Página MAL | Principais | Dubladores BR | Busca: posição | Busca + ano |',
  '|---|---|---|---|---|---|---|---|---|',
  ...linhas
].join('\n')

console.log('\n' + resumo)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo + '\n')
