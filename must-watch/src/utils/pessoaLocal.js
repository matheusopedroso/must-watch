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

export const idLocalDe = (nome) => {
  const slug = slugPessoa(nome)
  return slug ? `${PREFIXO_LOCAL}${slug}` : null
}

export const ehIdLocal = (valor) => typeof valor === 'string' && valor.startsWith(PREFIXO_LOCAL)

// Identificador de uma pessoa numa lista de dubladores: id do TMDB ou id local
export const idDaPessoa = (d) => (d?.id ? Number(d.id) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))
