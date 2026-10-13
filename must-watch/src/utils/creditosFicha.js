/*
 * "Direção de dublagem" e "Tradução" na página da pessoa: o índice indices/creditosFicha
 * (montado pela rotina semanal em functions/creditosFicha.js) lido para UM nome.
 * O nome é casado normalizado, do mesmo jeito dos dois lados (testes em
 * tests/creditos-ficha.test.mjs conferem que app e servidor normalizam igual).
 *
 *   índice: { partes, nomes: JSON { nome: [[curta, 'd'|'t', estudio, ano]] }, obras: JSON { curta: [titulo, poster, ano] } }
 */
import { chaveLonga, hashTexto } from '@/utils/vozes'

export const ROTULO_FUNCAO = { d: 'Direção de dublagem', t: 'Tradução' }

/* "Orlando Viggiani" / "ORLANDO  VIGGIÁNI" → "orlando viggiani" (o mesmo de functions/creditosFicha.js) */
export const chaveDeNome = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export const parteDoNome = (chave, partes) => (partes > 1 ? hashTexto(chave) % partes : 0)

const json = (texto, padrao) => { try { return JSON.parse(texto || '') ?? padrao } catch { return padrao } }

/*
 * Os créditos de um nome, a partir do documento da parte dele:
 *   → { direcao: [obra], traducao: [obra] }, cada obra no formato das listas de créditos
 *     { chave, tipo, id, titulo, poster, ano, funcoes: ['Delart · 2011'] } (o mais novo primeiro)
 */
export function creditosDoNome(docParte, nome) {
  const vazio = { direcao: [], traducao: [] }
  if (!docParte || !nome) return vazio
  const lista = json(docParte.nomes, {})[chaveDeNome(nome)] || []
  const obras = json(docParte.obras, {})
  const saida = { direcao: [], traducao: [] }
  for (const [curta, funcao, estudio, anoVersao] of lista) {
    const chave = chaveLonga(curta)
    const info = obras[curta]
    if (!chave || !info) continue // obra sem título conhecido: não dá para mostrar
    const [tipo, id] = chave.split(':')
    const obra = {
      chave, tipo, id: Number(id), titulo: info[0], poster: info[1] || null, ano: info[2] || null,
      funcoes: [[estudio, anoVersao].filter(Boolean).join(' · ')].filter(Boolean),
    }
    if (funcao === 'd') saida.direcao.push(obra)
    else if (funcao === 't') saida.traducao.push(obra)
  }
  const recentes = (a, b) => String(b.ano || '').localeCompare(String(a.ano || ''))
  saida.direcao.sort(recentes)
  saida.traducao.sort(recentes)
  return saida
}
