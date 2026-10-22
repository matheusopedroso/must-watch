/*
 * Pessoas sem página no TMDB (ex.: dubladores só da Dublagem Wiki) ganham um id
 * do próprio app: "mw-" + nome normalizado. Mesmo nome = mesma pessoa, ignorando
 * acentos e maiúsculas ("Márcio Simões" e "Marcio Simoes" viram "mw-marcio-simoes").
 */
export const PREFIXO_LOCAL = 'mw-'

export const slugPessoa = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

/* FNV-1a de 32 bits em base 36: curto, estável e igual no app e no servidor */
function resumoDoNome(texto) {
  let h = 0x811c9dc5
  for (const c of texto) {
    h ^= c.codePointAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

/*
 * Nome sem nenhuma letra do nosso alfabeto ("朝倉あき", "Тимур"): o slug sai vazio. Antes o id
 * ficava null e o link da pessoa quebrava a tela ("Missing required param id", no Sentry);
 * agora vira "mw-u-<resumo do nome>" (u = unicode), o mesmo para o mesmo nome.
 */
export const idLocalDe = (nome) => {
  const slug = slugPessoa(nome)
  if (slug) return `${PREFIXO_LOCAL}${slug}`
  const limpo = String(nome || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')
  return /[\p{L}\p{N}]/u.test(limpo) ? `${PREFIXO_LOCAL}u-${resumoDoNome(limpo)}` : null
}

export const ehIdLocal = (valor) => typeof valor === 'string' && valor.startsWith(PREFIXO_LOCAL)

// Identificador de uma pessoa numa lista de dubladores: id do TMDB ou id local
export const idDaPessoa = (d) => (d?.id ? Number(d.id) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))
