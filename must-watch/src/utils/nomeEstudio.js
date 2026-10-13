/*
 * Nome e slug de estúdio de dublagem — só regra, sem banco (o app inteiro usa; o servidor tem a
 * mesma em functions/vinculos.js). Testes em tests/parser-wiki.test.mjs.
 */

/*
 * Nome de estúdio limpo. Importações antigas gravaram o resto da linha do infobox junto
 * ("Megassom|direção_de_dublagem_1=..."): fica só o que vem antes do "|". E o trecho de
 * temporada colado no nome ("Tecniart 4ª Temporada", "AK Produções 1ª-4ª", "Dubbing Company
 * (1ª-4ª)", "Vox Mundi 4ª em diante") sai: é o mesmo estúdio.
 */
export function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split('|')[0]
    .replace(/[[\]{}]/g, '')          // colchetes/chaves soltos: "[Master Sound", "VTI }}"
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')  // "Álamo - SP" -> "Álamo"
    .replace(/\s+/g, ' ').trim()
    .replace(/\s*\((?=[^)]*(?:\d+\s*[ªº°]|temporad|em diante))[^)]*\)\s*$/i, '') // "(1ª-4ª)", "(4ª Temporada)"
    .replace(/\s*\(\s*T?\d+(?:\s*(?:[-–]|a|e)\s*\d+)*\s*\)\s*$|\s+T?\d+\s*[-–]\s*\d+\s*$/i, '') // "(1-4)", "(T1 a 4)", "1-4"
    .replace(/\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i, '')
    .slice(0, 120)
  // "?", "?-SP", "-": estúdio desconhecido; "RJ", "São Paulo": só o local
  // menos de 2 letras/números ("a", "-") não é nome
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}

const slugDe = (texto) => String(texto || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

/*
 * O slug é o id do estúdio (estudios/{slug}, página /estudio/{slug}): "Dublavídeo" e "dublavideo"
 * viram o mesmo, e o nome passa pela limpeza antes ("Tecniart 4ª Temporada" → tecniart) — senão o
 * link de um nome sujo levaria a uma página que não existe.
 */
export const slugEstudio = (nome) => slugDe(limparNomeEstudio(nome) || nome)
