/*
 * O ano da dublagem na prévia do "Importar dublagem" (22/12/2026, Fase 2 parte 2): a lista das versões que a obra vai
 * ter (as cadastradas + as que as fontes trazem, juntas como na gravação: fichaDublagem.js → juntarFichas), com o
 * ano de cada uma e o que o admin digitou para as que vêm sem. O ano entra na ficha e daí no índice de cada voz
 * importada (utils/versoesDublagem.js → anoDaDublagem: só quando é depois do lançamento — a redublagem).
 * Só regra; testes em tests/ano-das-versoes.test.mjs. Quem usa: composables/usePreviaDaImportacao.js e useGravarImportacao.js.
 */
import { juntarFichas, normalizarFicha } from '@/utils/fichaDublagem'
import { chaveEstudio } from '@/utils/versoesDublagem'

/* a chave de uma versão que não muda entre a prévia e a gravação: o estúdio (normalizado) e quantas antes têm o mesmo */
export function chavesDasVersoes(versoes = []) {
  const vistos = {}
  return versoes.map((v) => {
    const base = chaveEstudio(v?.estudio) || '-'
    vistos[base] = (vistos[base] || 0) + 1
    return `${base}#${vistos[base]}`
  })
}

/*
 * As versões da obra depois da importação. → [{ chave, estudio, ano, de: 'cadastrada' | fonteId }]
 * Sem nenhuma (a obra sem ficha e as fontes sem infobox): uma linha só, { chave: 'nova' }, para o ano da dublagem.
 */
export function versoesDaPrevia(fichaAtual = null, fontes = []) {
  const atuais = normalizarFicha(fichaAtual).versoes
  let ficha = { versoes: atuais }
  const de = atuais.map(() => 'cadastrada')
  for (const f of fontes) {
    const vindas = normalizarFicha(f?.resultado?.ficha).versoes
    if (!vindas.length) continue
    ficha = juntarFichas(ficha, { versoes: vindas }).ficha
    while (de.length < ficha.versoes.length) de.push(f.id)
  }
  if (!ficha.versoes.length) return [{ chave: 'nova', estudio: null, ano: null, de: 'nova' }]
  const chaves = chavesDasVersoes(ficha.versoes)
  return ficha.versoes.map((v, i) => ({ chave: chaves[i], estudio: v.estudio || null, ano: v.ano || null, de: de[i] }))
}

/* o ano digitado, se é um ano de dublagem possível (1930 até o ano que vem) → '2005' ou null */
export function anoValido(texto, hoje = new Date()) {
  const s = String(texto ?? '').trim()
  if (!/^\d{4}$/.test(s)) return null
  const n = Number(s)
  return n >= 1930 && n <= hoje.getFullYear() + 1 ? s : null
}

/* a ficha final com os anos digitados nas versões que estavam sem → { ficha, mudou } */
export function comAnosDigitados(ficha, anos = {}) {
  const versoes = normalizarFicha(ficha).versoes
  const chaves = chavesDasVersoes(versoes)
  let mudou = false
  const final = versoes.map((v, i) => {
    const ano = anoValido(anos[chaves[i]])
    if (v.ano || !ano) return v
    mudou = true
    return { ...v, ano }
  })
  return { ficha: { versoes: final }, mudou }
}

/* a obra sem versão nenhuma e o ano digitado: a ficha de uma versão (o estúdio padrão), para as vozes ganharem a versão */
export const fichaDoAnoNovo = (estudio, ano) => (anoValido(ano) ? { versoes: [{ estudio: estudio || '', ano: anoValido(ano) }] } : null)
