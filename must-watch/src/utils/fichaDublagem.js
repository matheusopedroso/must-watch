/*
 * Ficha da dublagem de uma obra: uma "versão" por dublagem/estúdio
 * (ex.: Herbert Richers 1980 · Delart 1997 · Delart 2015).
 *   { versoes: [{ estudio, ano, direcao, traducao, midia }] }
 * Formato antigo ({ direcao, traducao, midia } soltos) vira uma versão só.
 */
const CAMPOS = ['estudio', 'ano', 'direcao', 'traducao', 'midia']
const LIMITES = { estudio: 120, ano: 20, direcao: 300, traducao: 300, midia: 300 }
export const MAX_VERSOES = 6

const texto = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max)

export function limparVersao(v) {
  const saida = {}
  for (const c of CAMPOS) {
    const valor = texto(v?.[c], LIMITES[c])
    if (valor) saida[c] = valor
  }
  return saida
}

const temConteudo = (v) => CAMPOS.some((c) => v[c])

export function normalizarFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return { versoes: [] }
  let versoes = Array.isArray(ficha.versoes) ? ficha.versoes : []
  // formato antigo: campos soltos = uma versão
  if (!versoes.length && (ficha.direcao || ficha.traducao || ficha.midia)) {
    versoes = [{ direcao: ficha.direcao, traducao: ficha.traducao, midia: ficha.midia }]
  }
  // mídia geral (wiki) vale para as versões que não têm a própria
  const versoesLimpas = versoes.map((v) => limparVersao({ ...v, midia: v?.midia || ficha.midia }))
  return { versoes: versoesLimpas.filter(temConteudo).slice(0, MAX_VERSOES) }
}

// rótulo da aba: estúdio (+ ano) ou "1ª dublagem"
export const rotuloVersao = (v, i) => [v.estudio || `${i + 1}ª dublagem`, v.ano].filter(Boolean).join(' · ')
