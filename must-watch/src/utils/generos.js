/*
 * Os gêneros do app: os de FILME do TMDB (CATALOGO_GENEROS; stores/config.js reexporta). Na série
 * o TMDB usa outros ids (e junta alguns): GENEROS_TV traz o equivalente de cada um. Usado pela
 * Sessão do dia (stores/sessao.js) e pelo "O que ver" (utils/oQueVer.js).
 */
export const CATALOGO_GENEROS = [
  { id: 28, nome: 'Ação' },
  { id: 12, nome: 'Aventura' },
  { id: 16, nome: 'Animação' },
  { id: 35, nome: 'Comédia' },
  { id: 80, nome: 'Crime' },
  { id: 99, nome: 'Documentário' },
  { id: 18, nome: 'Drama' },
  { id: 10751, nome: 'Família' },
  { id: 14, nome: 'Fantasia' },
  { id: 36, nome: 'História' },
  { id: 27, nome: 'Terror' },
  { id: 10402, nome: 'Música' },
  { id: 9648, nome: 'Mistério' },
  { id: 10749, nome: 'Romance' },
  { id: 878, nome: 'Ficção científica' },
  { id: 53, nome: 'Suspense' },
  { id: 10752, nome: 'Guerra' },
  { id: 37, nome: 'Faroeste' },
]

export const GENEROS_TV = {
  // mesmo id ou equivalente direto
  16: 16, // Animação
  35: 35, // Comédia
  80: 80, // Crime
  99: 99, // Documentário
  18: 18, // Drama
  10751: 10751, // Família
  36: 36, // História
  9648: 9648, // Mistério
  10402: 35, // Música -> Comédia/variedades quando não há gênero musical próprio em TV
  37: 37, // Faroeste
  // equivalentes aproximados para gêneros sem correspondente 1:1 em TV
  28: 10759, // Ação -> Action & Adventure
  12: 10759, // Aventura -> Action & Adventure
  14: 10765, // Fantasia -> Sci-Fi & Fantasy
  27: 10765, // Terror -> Sci-Fi & Fantasy
  878: 10765, // Ficção científica -> Sci-Fi & Fantasy
  53: 9648, // Suspense -> Mystery
  10749: 18, // Romance -> Drama
  10752: 10768, // Guerra -> War & Politics
}

/* o id do gênero para o tipo (filme: o mesmo; série: o equivalente, ou null se não houver) */
export function generoPara(tipo, generoId) {
  if (!generoId || tipo !== 'serie') return generoId
  return GENEROS_TV[generoId] ?? null
}
