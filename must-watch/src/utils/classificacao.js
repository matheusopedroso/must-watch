/* Textos e ícones da aba "Guia de pais" */

export const SIGNIFICADO_CLASSIFICACAO = {
  L: 'Livre para todos os públicos',
  10: 'Não recomendado para menores de 10 anos',
  12: 'Não recomendado para menores de 12 anos',
  14: 'Não recomendado para menores de 14 anos',
  16: 'Não recomendado para menores de 16 anos',
  18: 'Não recomendado para menores de 18 anos',
  G: 'Livre (classificação americana)',
  PG: 'Orientação dos pais sugerida (EUA)',
  'PG-13': 'Inadequado para menores de 13 anos (EUA)',
  R: 'Menores de 17 só acompanhados (EUA)',
  'NC-17': 'Proibido para menores de 17 anos (EUA)',
  'TV-Y': 'Livre para crianças (EUA)',
  'TV-Y7': 'Para maiores de 7 anos (EUA)',
  'TV-G': 'Livre para todos os públicos (EUA)',
  'TV-PG': 'Orientação dos pais sugerida (EUA)',
  'TV-14': 'Inadequado para menores de 14 anos (EUA)',
  'TV-MA': 'Somente para adultos (EUA)',
}

export function iconeDescritor(descritor) {
  const t = descritor.toLowerCase()
  if (t.includes('violência extrema') || t.includes('crueldade')) return '💀'
  if (t.includes('violência') || t.includes('agress')) return '💥'
  if (t.includes('arma')) return '🔫'
  if (t.includes('linguagem') || t.includes('palavr')) return '🗣️'
  if (t.includes('sexo') || t.includes('sexual') || t.includes('erotismo')) return '💋'
  if (t.includes('nudez')) return '🩲'
  if (
    t.includes('drogas lícitas') ||
    t.includes('álcool') ||
    t.includes('alcool') ||
    t.includes('tabaco')
  )
    return '🍺'
  if (t.includes('droga')) return '💊'
  if (t.includes('medo') || t.includes('terror') || t.includes('tensão')) return '👻'
  if (t.includes('crime')) return '🚨'
  if (t.includes('suicídio') || t.includes('mutilação')) return '🆘'
  if (t.includes('discriminação') || t.includes('preconceito')) return '🚫'
  return '⚠️'
}
