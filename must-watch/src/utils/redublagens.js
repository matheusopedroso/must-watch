/*
 * Página Redublagens: o índice indices/redublagens (functions/redublagens.js) para os cartões.
 * Testes em tests/comparar-dublagens.test.mjs.
 */
import { chaveLonga } from '@/utils/vozes'

/* → [{ chave, tipo, id, titulo, poster, ano, versoes: [{ estudio, ano }] }] (a ordem do índice) */
export function lerRedublagens(doc) {
  if (!doc || doc.versao !== 1 || typeof doc.itens !== 'string') return []
  let itens
  try { itens = JSON.parse(doc.itens) } catch { return [] }
  return (Array.isArray(itens) ? itens : []).map(([curta, titulo, poster, ano, versoes]) => {
    const chave = chaveLonga(curta)
    if (!chave || !titulo) return null
    const [tipo, id] = chave.split(':')
    return {
      chave, tipo, id: Number(id), titulo, poster: poster || null, ano: ano || null,
      versoes: (Array.isArray(versoes) ? versoes : []).map(([estudio, anoVersao]) => ({ estudio: estudio || '', ano: anoVersao || '' })),
    }
  }).filter(Boolean)
}

/* "Herbert Richers (1980) · Delart (2011)" */
export const resumoDasVersoes = (versoes = []) => versoes
  .map((v) => [v.estudio || 'Estúdio não informado', v.ano && `(${v.ano})`].filter(Boolean).join(' '))
  .join(' · ')
