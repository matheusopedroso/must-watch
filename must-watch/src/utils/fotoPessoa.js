/*
 * A foto que a página de uma pessoa mostra: a própria (pessoas/{id}.foto: a enviada ou a da
 * Dublagem Wiki) quando está marcada como "Meu" (sobrepor: ['foto']), senão a do TMDB, senão a
 * própria. Uma regra só para o app (stores/pessoas.js → fotoFinal) e para o servidor
 * (functions/previaLink.js, que pede ao navegador para baixar essa foto antes de o app subir).
 */
export function fotoExibidaDaPessoa(complemento, fotoTmdb) {
  const propria = complemento?.foto || null
  if (propria && complemento?.sobrepor?.includes('foto')) return propria
  return fotoTmdb || propria || null
}
