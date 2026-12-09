// Confirma no TMDB os "casamentos para conferir" que a rotina de domingo lista no log (utils/suspeitosDeCasamento.js).
// Nada no banco: só o elenco de cada obra no TMDB.
//
//   node --import ./tests/registrar.mjs scripts/conferirCasamentos.mjs lista.json
//     lista.json: o JSON da linha do log, [[chave, atorId, personagem, dubladores], …]
//     Precisa da chave do TMDB (TMDB_KEY, ou VITE_TMDB_KEY no .env.local).
//
// Para cada um, o personagem do ator no TMDB decide:
//   erro provável  no TMDB ele é o próprio X ("Hae Sung"), e o nome gravado é "Mãe do X": a voz da mãe foi parar nele
//                  (reimporte a obra: a prévia agora separa as duas linhas)
//   certo          no TMDB ele também é o parente ("Hae Sung's Mom"): o ator faz mesmo a mãe
//   conferir       nenhum dos dois
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pareceRelacao } from '@/utils/suspeitosDeCasamento'
import { papelPrincipal } from '@/utils/personagem'
import { paraComparar } from '@/utils/texto'

const arquivo = process.argv[2]
if (!arquivo) { console.error('uso: scripts/conferirCasamentos.mjs lista.json'); process.exit(1) }
const lista = JSON.parse(readFileSync(arquivo, 'utf8'))

function chaveTmdb() {
  if (process.env.TMDB_KEY) return process.env.TMDB_KEY
  const env = join(import.meta.dirname, '..', '.env.local')
  const m = existsSync(env) && readFileSync(env, 'utf8').match(/^VITE_TMDB_KEY=(.*)$/m)
  if (!m) throw new Error('sem a chave do TMDB (TMDB_KEY ou VITE_TMDB_KEY no .env.local)')
  return m[1].trim()
}
const elencos = new Map()
async function elenco(chave) {
  if (elencos.has(chave)) return elencos.get(chave)
  const [tipo, id] = chave.split(':')
  const url = new URL(`https://api.themoviedb.org/3/${tipo === 'serie' ? 'tv' : 'movie'}/${id}`)
  url.searchParams.set('api_key', chaveTmdb())
  url.searchParams.set('append_to_response', tipo === 'serie' ? 'aggregate_credits' : 'credits')
  const d = await (await fetch(url)).json()
  const cast = tipo === 'serie' ? (d.aggregate_credits?.cast || []) : (d.credits?.cast || [])
  const r = { titulo: d.title || d.name || chave, porId: new Map(cast.map((p) => [String(p.id), { nome: p.name, personagem: p.character || papelPrincipal(p.roles) || '' }])) }
  elencos.set(chave, r)
  return r
}

const veredito = (gravado, noTmdb) => {
  if (!noTmdb) return 'conferir'
  if (pareceRelacao(noTmdb) || /\b(mom|mother|dad|father|wife|husband|friend|brother|sister|son|daughter)\b/i.test(noTmdb)) return 'certo'
  const alvo = paraComparar(noTmdb)
  return alvo && paraComparar(gravado).includes(alvo) ? 'erro provável' : 'conferir'
}

const linhas = ['| Obra | Ator (TMDB) | Gravado na obra | No TMDB | Dubladores | Veredito |', '|---|---|---|---|---|---|']
const contagem = {}
for (const [chave, atorId, personagem, dubladores] of lista) {
  const e = await elenco(chave)
  const ator = e.porId.get(String(atorId))
  const v = veredito(personagem, ator?.personagem)
  contagem[v] = (contagem[v] || 0) + 1
  linhas.push(`| ${e.titulo} (${chave}) | ${ator?.nome || atorId} | ${personagem} | ${ator?.personagem || '—'} | ${dubladores} | **${v}** |`)
}
console.log(linhas.join('\n'))
console.log(`\n${Object.entries(contagem).map(([k, n]) => `${k}: ${n}`).join(' · ')}`)
