/*
 * Mede o ANO DA DUBLAGEM no que já está cadastrado (22/12/2026, etapa 2 de docs/superpowers/specs/2026-12-18-ano-da-
 * dublagem-design.md): quantas versões têm ano e quantas obras têm uma versão feita DEPOIS do lançamento (as que a
 * migração tocaria). Lê só os índices abertos pela borda (indices/redublagens e indices/obrasDubladas): NENHUMA leitura
 * no Firestore. As obras de uma versão só não estão no índice das redublagens (ficam de fora desta conta).
 *   node scripts/medirAnoDublagem.mjs [--exemplos 10]
 */
const BORDA = 'https://mustwatch.com.br/dados/indices/'
const nExemplos = Number(process.argv[process.argv.indexOf('--exemplos') + 1]) || 10

async function indice(id) {
  const r = await fetch(BORDA + id)
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`)
  return (await r.json()).dados
}

const [redublagens, dubladas] = await Promise.all([indice('redublagens'), indice('obrasDubladas')])
const itens = JSON.parse(redublagens.itens)
let versoes = 0
let comAno = 0
let obrasComAno = 0
let obrasDepois = 0
let versoesDepois = 0
const exemplos = []
for (const [, titulo, , ano, lista] of itens) {
  versoes += lista.length
  const anos = lista.map(([, a]) => a).filter(Boolean)
  comAno += anos.length
  if (anos.length) obrasComAno++
  const depois = anos.filter((a) => ano && a > ano)
  versoesDepois += depois.length
  if (depois.length) {
    obrasDepois++
    if (exemplos.length < nExemplos) exemplos.push(`${titulo} (${ano}): ${lista.map(([e, a]) => `${e || '?'}${a ? ` ${a}` : ''}`).join(' · ')}`)
  }
}
const pct = (a, b) => `${Math.round((100 * a) / Math.max(b, 1))}%`
console.log(`Obras com voz: ${dubladas.total}`)
console.log(`Obras com 2+ versões: ${itens.length} — ${versoes} versões, ${comAno} com ano (${pct(comAno, versoes)})`)
console.log(`Obras com alguma versão com ano: ${obrasComAno}`)
console.log(`Obras com versão feita depois do lançamento (a migração tocaria): ${obrasDepois} (${versoesDepois} versões)`)
console.log('\nExemplos:')
for (const e of exemplos) console.log(`  ${e}`)
