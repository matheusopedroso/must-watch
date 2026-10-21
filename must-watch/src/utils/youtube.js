/*
 * O código do vídeo (11 caracteres) a partir do que a pessoa cola: link do YouTube em qualquer
 * formato (watch?v=, youtu.be/, /shorts/, /embed/, /live/, com ou sem www/m./music.) ou o código puro.
 * Usado no app (ModalTrailerDublado.vue) e no servidor (functions/trailerDublado.js, via
 * functions/gerado/dublagem.cjs). Testes em tests/youtube.test.mjs.
 */
const CODIGO = /^[A-Za-z0-9_-]{11}$/

export function idDoVideoYoutube(texto) {
  const valor = String(texto || '').trim()
  if (CODIGO.test(valor)) return valor
  let url
  try {
    url = new URL(/^https?:\/\//i.test(valor) ? valor : `https://${valor}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let id = null
  if (host === 'youtu.be') id = url.pathname.split('/')[1]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] || null
  }
  return id && CODIGO.test(id) ? id : null
}

export const miniaturaYoutube = (id) => (id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : '')
