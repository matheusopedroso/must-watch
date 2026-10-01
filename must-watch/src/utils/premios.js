/*
 * Resumo de prêmios do OMDb (sempre em inglês) para português. O texto segue
 * poucos padrões; o que não for reconhecido fica como veio.
 *   "Won 2 Oscars. 50 wins & 120 nominations total"
 *     -> "Ganhou 2 Oscars. 50 vitórias e 120 indicações no total"
 */
const n = (v) => Number(v)
const plural = (q, um, varios) => `${q} ${n(q) === 1 ? um : varios}`

const REGRAS = [
  [/Won (\d+) Oscars?\./i, (_, q) => `Ganhou ${plural(q, 'Oscar', 'Oscars')}.`],
  [/Nominated for (\d+) Oscars?\./i, (_, q) => `Indicado a ${plural(q, 'Oscar', 'Oscars')}.`],
  [/Won (\d+) Primetime Emmys?\./i, (_, q) => `Ganhou ${plural(q, 'Emmy', 'Emmys')}.`],
  [/Nominated for (\d+) Primetime Emmys?\./i, (_, q) => `Indicado a ${plural(q, 'Emmy', 'Emmys')}.`],
  [/Won (\d+) BAFTA Awards?\./i, (_, q) => `Ganhou ${plural(q, 'BAFTA', 'BAFTAs')}.`],
  [/Nominated for (\d+) BAFTA Awards?\./i, (_, q) => `Indicado a ${plural(q, 'BAFTA', 'BAFTAs')}.`],
  [/Won (\d+) Golden Globes?\./i, (_, q) => `Ganhou ${plural(q, 'Globo de Ouro', 'Globos de Ouro')}.`],
  [/Nominated for (\d+) Golden Globes?\./i, (_, q) => `Indicado a ${plural(q, 'Globo de Ouro', 'Globos de Ouro')}.`],
  [/(\d+) wins? & (\d+) nominations? total/i, (_, v, i) => `${plural(v, 'vitória', 'vitórias')} e ${plural(i, 'indicação', 'indicações')} no total`],
  [/(\d+) wins? & (\d+) nominations?/i, (_, v, i) => `${plural(v, 'vitória', 'vitórias')} e ${plural(i, 'indicação', 'indicações')}`],
  [/(\d+) wins? total/i, (_, v) => `${plural(v, 'vitória', 'vitórias')} no total`],
  [/(\d+) nominations? total/i, (_, i) => `${plural(i, 'indicação', 'indicações')} no total`],
  [/(\d+) wins?\b/i, (_, v) => plural(v, 'vitória', 'vitórias')],
  [/(\d+) nominations?\b/i, (_, i) => plural(i, 'indicação', 'indicações')],
]

export function premiosPtBr(texto) {
  if (!texto || texto === 'N/A') return null
  let s = String(texto)
  for (const [padrao, troca] of REGRAS) s = s.replace(padrao, troca)
  return s.trim()
}
