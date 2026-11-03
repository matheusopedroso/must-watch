/*
 * O que conta como "dá para ver no streaming" no TMDB: assinatura, grátis e com anúncios.
 * Sem isso, um filtro de "Meus streamings" deixaria entrar o que só dá para alugar ou comprar.
 */
export const MONETIZACAO_STREAMING = 'flatrate|free|ads'

/* o título está em algum dos streamings da pessoa (assinatura, grátis ou com anúncios)? */
export function nosMeusStreamings(provedores, meus) {
  if (!provedores || !meus?.size) return false
  return [...(provedores.assinatura || []), ...(provedores.gratis || []), ...(provedores.anuncios || [])]
    .some((x) => meus.has(x.id))
}

/*
  Alguns provedores do TMDB são um "canal extra" contratado dentro de outro serviço
  (ex.: Paramount+ Amazon Channel). Separa o nome do serviço do aviso de canal extra.
*/
export function analisarProvedor(nomeOriginal) {
  const m = nomeOriginal.match(
    /^(.*?)\s+(Amazon Channel|Apple TV Channel|Roku Premium Channel|Channel)$/i,
  )
  if (m) {
    const via = m[2].replace(/Channel$/i, '').trim() || 'outro app'
    return { nome: m[1].trim(), extra: `canal extra via ${via}` }
  }
  return { nome: nomeOriginal, extra: null }
}

/*
 * Está num streaming (assinatura, grátis ou com anúncios — aluguel e compra não contam)? Com
 * "Meus streamings" escolhidos, só nos seus. Sem os provedores (não buscou, sem rede): não.
 */
export function estaNosStreamings(provedores, meus = new Set()) {
  if (!provedores) return false
  const streaming = [...(provedores.assinatura || []), ...(provedores.gratis || []), ...(provedores.anuncios || [])]
  return meus.size ? streaming.some((p) => meus.has(p.id)) : streaming.length > 0
}

/*
 * Onde assistir, resumido para um cartão: streaming (assinatura, grátis, com anúncios) primeiro,
 * os de "Meus streamings" na frente; sem streaming, mostra que dá para alugar ou comprar.
 *   provedores: saída de provedoresDaRegiao (TMDB) ou null; meus: Set de ids dos streamings da pessoa
 *   → { lista: [{ id, nome, logo }], rotulo: '' | 'Alugar ou comprar', meu: true se o 1º é da pessoa }
 */
export function resumoOndeAssistir(provedores, meus = new Set(), { maxStreaming = 4, maxLoja = 3 } = {}) {
  if (!provedores) return { lista: [], rotulo: '', meu: false }
  const vistos = new Set()
  const unicos = (l) => (l || []).filter((x) => x.logo && !vistos.has(x.id) && vistos.add(x.id))
  const streaming = unicos([...(provedores.assinatura || []), ...(provedores.gratis || []), ...(provedores.anuncios || [])])
    .sort((a, b) => Number(meus.has(b.id)) - Number(meus.has(a.id)))
  if (streaming.length) return { lista: streaming.slice(0, maxStreaming), rotulo: '', meu: meus.has(streaming[0].id) }
  const loja = unicos([...(provedores.aluguel || []), ...(provedores.compra || [])])
  return { lista: loja.slice(0, maxLoja), rotulo: loja.length ? 'Alugar ou comprar' : '', meu: false }
}
