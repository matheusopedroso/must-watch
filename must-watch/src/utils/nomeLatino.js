/*
 * Nome em outro alfabeto (朝倉あき, 김태리, 周星驰): o TMDB guarda assim e a wiki (e quem lê) escreve
 * "Aki Asakura". Os outros nomes da pessoa no TMDB (also_known_as) trazem a forma latina.
 * Usado na importação (utils/correspondenciaWiki.js) e na tela (services/nomesLatinos.js). Sem
 * nenhum nome latino no TMDB, o cirílico é transliterado (transliterarCirilico, abaixo).
 * Testes em tests/correspondencia-wiki.test.mjs e tests/nome-latino.test.mjs.
 */
export const nomeForaDoLatim = (nome) => Boolean(String(nome || '').trim()) && !/\p{Script=Latin}/u.test(nome)

/* dos outros nomes do TMDB, os escritos só em letras latinas ("Aki Asakura", "Asakura Aki") */
export const nomesLatinos = (nomes = []) => [...new Set((Array.isArray(nomes) ? nomes : [])
  .map((n) => String(n || '').trim())
  .filter((n) => /\p{Script=Latin}/u.test(n) && /^[\p{Script=Latin}\s.'’-]+$/u.test(n)))].slice(0, 8)

/* o nome para mostrar no lugar de um nome em outro alfabeto; null quando não precisa ou não há */
export const nomeLatino = (nome, outros = []) => (nomeForaDoLatim(nome) ? nomesLatinos(outros)[0] || null : null)

/*
 * Cirílico → letras latinas, para quem o TMDB não tem nenhum nome latino (Лев Зулькарнаев →
 * "Lev Zulkarnaev", Степан Белозёров → "Stepan Belozyorov"). A grafia que se vê em créditos e
 * sites em inglês (ё → yo, х → kh, щ → shch; ь e ъ somem), com o ucraniano junto (і, ї, є, ґ).
 * Só o cirílico: japonês, coreano e chinês não têm conversão letra a letra que preste.
 * null quando o nome não é (todo) cirílico.
 */
const CIRILICO = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'u', ђ: 'dj', ј: 'j', љ: 'lj', њ: 'nj', ћ: 'c', џ: 'dz', ѓ: 'gj', ќ: 'kj', ѕ: 'dz',
}
export function transliterarCirilico(nome) {
  const texto = String(nome || '').trim()
  if (!texto || !/\p{Script=Cyrillic}/u.test(texto) || /\p{Script=Latin}/u.test(texto)) return null
  let saida = ''
  for (const letra of texto) {
    const minuscula = letra.toLowerCase()
    if (!(minuscula in CIRILICO)) { saida += letra; continue }
    const latina = CIRILICO[minuscula]
    saida += letra !== minuscula && latina ? latina[0].toUpperCase() + latina.slice(1) : latina
  }
  // o que sobrou fora do latim (um sinal raro) não vira nome pela metade
  return /^[\p{Script=Latin}\s.'’-]+$/u.test(saida) ? saida.replace(/\s+/g, ' ').trim() : null
}

/* "Буратино" → "Buratino (Буратино)": o original continua à vista, depois da leitura em letras latinas */
export function comTransliteracao(texto) {
  const latino = transliterarCirilico(texto)
  return latino ? `${latino} (${String(texto).trim()})` : String(texto || '')
}
