/*
 * Nome em outro alfabeto (朝倉あき, 김태리, 周星驰): o TMDB guarda assim e a wiki (e quem lê) escreve
 * "Aki Asakura". Os outros nomes da pessoa no TMDB (also_known_as) trazem a forma latina.
 * Usado na importação (utils/correspondenciaWiki.js) e na tela (services/nomesLatinos.js).
 * Testes em tests/correspondencia-wiki.test.mjs.
 */
export const nomeForaDoLatim = (nome) => Boolean(String(nome || '').trim()) && !/\p{Script=Latin}/u.test(nome)

/* dos outros nomes do TMDB, os escritos só em letras latinas ("Aki Asakura", "Asakura Aki") */
export const nomesLatinos = (nomes = []) => [...new Set((Array.isArray(nomes) ? nomes : [])
  .map((n) => String(n || '').trim())
  .filter((n) => /\p{Script=Latin}/u.test(n) && /^[\p{Script=Latin}\s.'’-]+$/u.test(n)))].slice(0, 8)

/* o nome para mostrar no lugar de um nome em outro alfabeto; null quando não precisa ou não há */
export const nomeLatino = (nome, outros = []) => (nomeForaDoLatim(nome) ? nomesLatinos(outros)[0] || null : null)
