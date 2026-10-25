/*
 * "Tem cena pós-créditos?" — o TMDB marca nas palavras-chave do título: "aftercreditsstinger"
 * (depois dos créditos) e "duringcreditsstinger" (no meio deles). Vêm na mesma consulta dos
 * detalhes (append "keywords", services/tmdb/detalhes.js): nada a mais. O selo fica no topo da
 * página do título (views/DetalhesView.vue). Testes em tests/cenas-creditos.test.mjs.
 */
const DEPOIS = { id: 179430, nome: 'aftercreditsstinger' }
const DURANTE = { id: 179431, nome: 'duringcreditsstinger' }

const bate = (k, alvo) => Number(k?.id) === alvo.id || String(k?.name || '').trim().toLowerCase() === alvo.nome

/* resposta do TMDB (filme: { keywords: [] }, série: { results: [] }) → { durante, depois } ou null */
export function cenasDosCreditos(keywords) {
  const lista = Array.isArray(keywords?.keywords) ? keywords.keywords : Array.isArray(keywords?.results) ? keywords.results : []
  const durante = lista.some((k) => bate(k, DURANTE))
  const depois = lista.some((k) => bate(k, DEPOIS))
  return durante || depois ? { durante, depois } : null
}

/* → { curto, longo }: o selo e o texto ao tocar/passar o mouse; null sem cena */
export function rotuloCreditos(cenas) {
  if (!cenas?.durante && !cenas?.depois) return null
  if (cenas.durante && cenas.depois) return { curto: 'Cenas nos créditos', longo: 'Tem cena durante e depois dos créditos: espere até o fim' }
  if (cenas.depois) return { curto: 'Pós-créditos', longo: 'Tem cena depois dos créditos: espere até o fim' }
  return { curto: 'Cena nos créditos', longo: 'Tem cena no meio dos créditos' }
}
