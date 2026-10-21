/*
 * De onde veio cada dado do complemento de uma pessoa (pessoas/{id}.origens), e o código e os
 * links do Wikidata. Serve para separar o que é livre (Wikidata: domínio público, CC0) do que
 * pede crédito e mesma licença (Dublagem Wiki, Wikipédia: CC BY-SA; fotos do Commons: a licença
 * de cada uma) do que é nosso (cadastro manual, biografia gerada pelo app).
 * Só regra. Testes em tests/origem-pessoa.test.mjs.
 */
export const CAMPOS_ORIGEM = ['foto', 'biografia', 'nascimento', 'falecimento', 'localNascimento', 'situacao']
export const ORIGENS = ['manual', 'gerada', 'wiki', 'wikipedia', 'wikidata', 'commons']
export const ROTULOS_ORIGEM = {
  manual: 'cadastro manual', gerada: 'gerada pelo app', wiki: 'Dublagem Wiki', wikipedia: 'Wikipédia',
  wikidata: 'Wikidata', commons: 'Wikimedia Commons',
}

/* o que vem do Wikidata/Wikipédia em "Completar dubladores", campo a campo */
export const ORIGEM_DA_WIKIPEDIA = {
  foto: 'commons', biografia: 'wikipedia', nascimento: 'wikidata', falecimento: 'wikidata', localNascimento: 'wikidata', situacao: 'wikidata',
}

export const codigoWikidata = (v) => (/^Q\d{1,12}$/.test(String(v || '')) ? String(v) : null)

/* só origens conhecidas, para campos conhecidos */
export function limparOrigens(origens) {
  const saida = {}
  for (const c of CAMPOS_ORIGEM) if (ORIGENS.includes(origens?.[c])) saida[c] = origens[c]
  return saida
}

/* os links da página do dublador: só os endereços dos sites esperados */
const SITES = {
  instagram: /^https:\/\/www\.instagram\.com\/[A-Za-z0-9._]{1,40}\/$/,
  x: /^https:\/\/x\.com\/[A-Za-z0-9_]{1,40}$/,
  imdb: /^https:\/\/www\.imdb\.com\/name\/nm\d{5,10}\/$/,
  wikipedia: /^https:\/\/pt\.wikipedia\.org\/wiki\/[^\s]{1,300}$/,
}
export const SITES_LINKS = Object.keys(SITES)
export function limparLinks(links) {
  const saida = {}
  for (const [site, regra] of Object.entries(SITES)) if (typeof links?.[site] === 'string' && regra.test(links[site])) saida[site] = links[site]
  return saida
}

/*
 * As origens depois de editar no modal: o que mudou vira "manual" (ou a origem sugerida — ex.: o
 * que veio do "Preencher pela wiki" e não foi mexido); o que não mudou mantém a de antes; o campo
 * vazio não tem origem.
 *   antes: o complemento salvo · depois: o que vai ser salvo · sugeridas: { campo: origem }
 */
export function origensDepoisDaEdicao({ antes = {}, depois = {}, sugeridas = {} } = {}) {
  const anteriores = limparOrigens(antes.origens)
  const saida = {}
  for (const c of CAMPOS_ORIGEM) {
    const valor = String(depois[c] || '').trim()
    if (!valor) continue
    if (ORIGENS.includes(sugeridas[c])) saida[c] = sugeridas[c]
    else if (valor === String(antes[c] || '').trim()) { if (anteriores[c]) saida[c] = anteriores[c] } else saida[c] = 'manual'
  }
  // a biografia já tem a sua origem (gerada, wiki, wikipedia, manual): as duas andam juntas
  if (saida.biografia && ORIGENS.includes(depois.origemBiografia)) saida.biografia = depois.origemBiografia
  return saida
}
