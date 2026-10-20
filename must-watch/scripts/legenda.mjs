/*
 * Converte uma legenda .srt na .vtt dos clássicos em domínio público:
 *   node scripts/legenda.mjs <arquivo.srt> <id do filme no TMDB> [atraso em segundos]
 * Grava em public/legendas/<id>.pt.vtt (é o caminho que utils/dominioPublico.js usa). Depois,
 * marque `legenda: true` no filme do ACERVO. O atraso empurra (positivo) ou adianta (negativo)
 * todas as falas, para encaixar na cópia do Internet Archive.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerLegenda, srtParaVtt } from '../src/utils/legendas.js'

const [entrada, id, atraso = '0'] = process.argv.slice(2)
if (!entrada || !/^\d+$/.test(id || '')) {
  console.error('Uso: node scripts/legenda.mjs <arquivo.srt> <id do TMDB> [atraso em segundos]')
  process.exit(1)
}
const texto = readFileSync(entrada, 'utf8')
const falas = lerLegenda(texto)
if (!falas.length) {
  console.error('Nenhuma fala reconhecida nesse arquivo.')
  process.exit(1)
}
const destino = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'legendas', `${id}.pt.vtt`)
mkdirSync(dirname(destino), { recursive: true })
writeFileSync(destino, srtParaVtt(texto, Number(atraso) || 0))
const ultima = falas.at(-1).fim
console.log(`${falas.length} falas → ${destino} (última termina em ${Math.floor(ultima / 60)}min${String(Math.round(ultima % 60)).padStart(2, '0')})`)
