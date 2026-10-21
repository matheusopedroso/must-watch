/*
 * Título sem sinopse em português do Brasil no TMDB: a melhor que houver nas traduções
 * (tv|movie/{id}/translations, 1 consulta, só quando falta): inglês, depois a do idioma original.
 * Português de Portugal NUNCA (decisão do produto: para o público brasileiro, soa como erro).
 * A tela avisa de onde veio (AbaDetalhes.vue).
 * Testes em tests/sinopse-traduzida.test.mjs.
 */
const NOMES = { en: 'inglês', es: 'espanhol', fr: 'francês', it: 'italiano', de: 'alemão', ja: 'japonês', ko: 'coreano' }

/* translations: a resposta do TMDB → { texto, idioma, rotulo } | null */
export function sinopseDasTraducoes(translations, { idiomaOriginal = '' } = {}) {
  // nada em português que não seja do Brasil (e a do Brasil já é a que veio vazia)
  const lista = (translations?.translations || []).filter((t) => String(t?.data?.overview || '').trim() && t.iso_639_1 !== 'pt')
  const achar = (fn) => lista.find(fn)
  const escolhida = achar((t) => t.iso_639_1 === 'en' && t.iso_3166_1 === 'US')
    || achar((t) => t.iso_639_1 === 'en')
    || (idiomaOriginal && achar((t) => t.iso_639_1 === idiomaOriginal))
  if (!escolhida) return null
  const idioma = escolhida.iso_639_1
  return {
    texto: escolhida.data.overview.trim(),
    idioma: `${idioma}-${escolhida.iso_3166_1 || ''}`.replace(/-$/, ''),
    rotulo: NOMES[idioma] || escolhida.english_name || idioma,
  }
}
