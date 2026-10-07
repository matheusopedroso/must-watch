/*
 Endereços das imagens do TMDB (pôster, fundo, cenas) e os srcset por tamanho de tela.
*/

const TAMANHOS = {
  p: 'https://image.tmdb.org/t/p/w92',   // avatares, logos e miniaturas
  s: 'https://image.tmdb.org/t/p/w154',  // imagens pequenas
  m: 'https://image.tmdb.org/t/p/w185',  // capas compactas e elenco
  c: 'https://image.tmdb.org/t/p/w342',  // cartões de mídia (4 colunas / 2 no mobile)
  g: 'https://image.tmdb.org/t/p/w500',  // pôsteres de detalhe
  h: 'https://image.tmdb.org/t/p/w1280', // hero/backdrop
}

export const imagem = (caminho, tamanho = 'g') => {
  if (!caminho) return null
  // foto de complemento local: já é um link completo
  if (/^https?:\/\//i.test(caminho)) return caminho
  const base = TAMANHOS[tamanho] || TAMANHOS.g
  return base + caminho
}

// Backdrops ocupam uma área muito maior que os pôsteres. Mantemos uma versão
// específica para evitar enviar um w500 esticado no hero.
export const imagemFundo = (caminho) => imagem(caminho, 'h')

/*
 * srcset: o navegador escolhe a versão do tamanho certo para a tela e a densidade
 * (celular comum baixa menos; tela retina recebe a nítida). Usar com `sizes` no <img>.
 * Fotos de complemento (link completo) não têm versões: devolve null (fica o src).
 */
const BASE_IMAGEM = 'https://image.tmdb.org/t/p/'
const montarSrcset = (caminho, larguras) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : larguras.map((w) => `${BASE_IMAGEM}w${w}${caminho} ${w}w`).join(', '))
export const srcsetPoster = (caminho) => montarSrcset(caminho, [185, 342, 500, 780])
export const srcsetFundo = (caminho) => montarSrcset(caminho, [780, 1280])
// imagens de episódio (stills): o TMDB só tem 185, 300 e o original (~1280–1920 px)
export const srcsetCena = (caminho) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : `${BASE_IMAGEM}w300${caminho} 300w, ${BASE_IMAGEM}original${caminho} 1280w`)
