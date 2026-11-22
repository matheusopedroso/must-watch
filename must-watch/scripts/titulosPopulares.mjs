/*
 * A lista dos títulos mais populares no Brasil para o "Você quis dizer…?" da Busca
 * (src/utils/sugestaoBusca.js). A busca do TMDB não perdoa erro de digitação
 * ("interestellar", "brekin bad" voltam vazios); com esta lista, o aparelho acha o título parecido.
 *
 *   npm run titulos-populares    (depois do build: grava dist/dados/titulos-populares.json)
 *
 * Roda na publicação (.github/workflows/ci.yml), com a chave do TMDB do .env.production.local
 * (ou do .env.local, aqui). Sem chave ou sem rede, não grava nada: a Busca só fica sem a sugestão.
 * Formato: { versao: 1, em, titulos: [[tipo ('f'|'s'), id, nome, original?], …], animacoes: ['f12', …] } na ordem de
 * popularidade (o primeiro ganha o empate). ~5 mil títulos, ~100 KB com gzip (o Hosting comprime).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const DESTINO = join(RAIZ, 'dist', 'dados', 'titulos-populares.json')
const PAGINAS = { movie: 150, tv: 100 } // 20 por página: 3 mil filmes e 2 mil séries
const POR_VEZ = 20 // pedidos ao mesmo tempo (o TMDB aceita ~40 por segundo)

function chaveTmdb() {
  for (const arquivo of ['.env.production.local', '.env.local']) {
    const caminho = join(RAIZ, arquivo)
    if (!existsSync(caminho)) continue
    const linha = readFileSync(caminho, 'utf8').split(/\r?\n/).find((l) => l.startsWith('VITE_TMDB_KEY='))
    const chave = linha?.slice('VITE_TMDB_KEY='.length).trim().replace(/^["']|["']$/g, '')
    if (chave) return chave
  }
  return process.env.VITE_TMDB_KEY || ''
}

// só o alfabeto latino entra como "original" (o japonês e o coreano não ajudam quem digita aqui)
const latino = (t) => /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]+$/u.test(t)

async function pagina(chave, tipo, n) {
  const params = new URLSearchParams({
    api_key: chave, language: 'pt-BR', sort_by: 'popularity.desc', page: String(n),
    'vote_count.gte': tipo === 'movie' ? '150' : '80', include_adult: 'false', watch_region: 'BR',
  })
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(`https://api.themoviedb.org/3/discover/${tipo}?${params}`)
      if (r.ok) return (await r.json()).results || []
      if (r.status !== 429 && r.status < 500) return []
    } catch { /* rede: tenta de novo */ }
    await new Promise((ok) => setTimeout(ok, 1000 * tentativa))
  }
  return []
}

async function main() {
  const chave = chaveTmdb()
  if (!chave) { console.log('titulos-populares: sem a chave do TMDB, nada a fazer'); return }
  const pedidos = Object.entries(PAGINAS).flatMap(([tipo, total]) => Array.from({ length: total }, (_, i) => [tipo, i + 1]))
  const resultados = []
  for (let i = 0; i < pedidos.length; i += POR_VEZ) {
    const lote = await Promise.all(pedidos.slice(i, i + POR_VEZ).map(([tipo, n]) => pagina(chave, tipo, n).then((r) => r.map((x) => [tipo, x]))))
    resultados.push(...lote.flat())
  }
  const vistos = new Set()
  const titulos = []
  // as animações da lista ("f12", "s1434"): o card do personagem não usa o rosto do ator original
  // nelas (seria a pessoa da voz, não o desenho) — src/utils/personagensDaObra.js
  const animacoes = []
  // filmes e séries intercalados pela popularidade do TMDB
  resultados.sort((a, b) => (b[1].popularity || 0) - (a[1].popularity || 0))
  for (const [tipo, x] of resultados) {
    const chaveItem = `${tipo}:${x.id}`
    const nome = String(x.title || x.name || '').trim()
    if (!nome || vistos.has(chaveItem)) continue
    vistos.add(chaveItem)
    const original = String(x.original_title || x.original_name || '').trim()
    const item = [tipo === 'movie' ? 'f' : 's', x.id, nome]
    if (original && original !== nome && latino(original)) item.push(original)
    titulos.push(item)
    if ((x.genre_ids || []).includes(16)) animacoes.push(`${item[0]}${x.id}`)
  }
  if (titulos.length < 500) { console.log(`titulos-populares: só ${titulos.length} títulos (TMDB fora?), não grava`); return }
  mkdirSync(join(RAIZ, 'dist', 'dados'), { recursive: true })
  writeFileSync(DESTINO, JSON.stringify({ versao: 1, em: new Date().toISOString().slice(0, 10), titulos, animacoes }))
  console.log(`titulos-populares: ${titulos.length} títulos em dist/dados/titulos-populares.json`)
}

main().catch((erro) => { console.warn('titulos-populares: falhou, a Busca fica sem a sugestão:', erro?.message || erro) })
