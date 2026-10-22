/*
 * Junta as três fontes de quem dá para ligar a uma dublagem (composables/useBuscaDePessoa.js):
 *   doApp   dubladores que o app já conhece (índice da Busca: TMDB e sem TMDB, com foto e nº de títulos)
 *   locais  pessoas sem TMDB do app (inclusive as que ainda não têm dublagem)
 *   tmdb    atores do TMDB
 * Nessa ordem: quem já dubla no app é o mais provável. A mesma pessoa vinda de duas fontes
 * aparece uma vez, com a foto da que tiver. Só regra; testes em tests/pessoas-da-busca.test.mjs.
 */
const idTmdb = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

/* qualquer formato → { id, local, nome, foto, obras } */
export function pessoaDaBusca(p = {}) {
  const local = typeof p.local === 'string' && p.local ? p.local : (String(p.id || '').startsWith('mw-') ? String(p.id) : null)
  return { id: local ? null : idTmdb(p.id), local, nome: String(p.nome || '').trim(), foto: p.foto || null, obras: Number(p.obras) || 0 }
}

const identidade = (p) => (p.local ? p.local : p.id ? `t${p.id}` : `n:${p.nome.toLowerCase()}`)

export function juntarPessoasDaBusca({ doApp = [], locais = [], tmdb = [] } = {}, max = 12) {
  const vistas = new Map()
  for (const bruto of [...doApp, ...locais, ...tmdb]) {
    const p = pessoaDaBusca(bruto)
    if (!p.nome || (!p.id && !p.local)) continue
    const chave = identidade(p)
    const ja = vistas.get(chave)
    if (ja) { if (!ja.foto && p.foto) ja.foto = p.foto; continue }
    vistas.set(chave, p)
  }
  return [...vistas.values()].slice(0, max)
}

/* "#123", "123" → 123 (id do TMDB digitado); senão null */
export const idDigitado = (texto) => {
  const m = /^#?(\d{1,9})$/.exec(String(texto || '').trim())
  return m ? Number(m[1]) : null
}
