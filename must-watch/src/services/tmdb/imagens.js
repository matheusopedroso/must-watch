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

/*
 * Imagem da Dublagem Wiki (static.wikia.nocookie.net) vai pela nossa ponte /img/wiki
 * (functions/imagemProxy.js): o CDN da wiki recusa (403) o pedido do navegador que não vem da própria
 * wiki, e a ponte manda o Referer dela. Vale até a cópia para o Storage (scripts/copiarFotosWiki.cjs)
 * trocar o link. No `npm run dev` não há a ponte: usa a do site no ar.
 */
const ORIGEM_PONTE = import.meta.env?.DEV ? 'https://mustwatch.com.br' : ''
export function pelaPonteWiki(url) {
  try {
    const u = new URL(url)
    if (u.hostname !== 'static.wikia.nocookie.net') return url
    return `${ORIGEM_PONTE}/img/wiki${u.pathname}${u.search}`
  } catch {
    return url
  }
}

export const imagem = (caminho, tamanho = 'g') => {
  if (!caminho) return null
  // foto de complemento local: já é um link completo (o da wiki, pela ponte)
  if (/^https?:\/\//i.test(caminho)) return pelaPonteWiki(caminho)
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
/* a foto grande de uma pessoa (o topo da página dela, o primeiro impacto): até a w780, para ficar
   nítida no celular, onde ocupa a largura inteira numa tela de alta densidade; o computador comum
   (260 px) fica na w342. Baixa primeiro (fetchpriority), para o peso maior não atrasar a página */
export const srcsetFoto = (caminho) => montarSrcset(caminho, [185, 342, 500, 780])
export const srcsetFundo = (caminho) => montarSrcset(caminho, [780, 1280])
/*
 * O banner do topo da Início, na largura da tela: vai até o original (as cenas do TMDB têm de
 * 1280 a 3840 px; 1920 é o mais comum). Só o navegador que precisa (tela larga, retina, celular
 * com a cena ampliada para cobrir a altura) baixa o original; os outros ficam no 780/1280.
 */
export const srcsetBanner = (caminho) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : `${BASE_IMAGEM}w780${caminho} 780w, ${BASE_IMAGEM}w1280${caminho} 1280w, ${BASE_IMAGEM}original${caminho} 1920w`)
/*
 * O `sizes` da cena do topo que preenche o banner das páginas (título, franquia, especial, listas):
 * a cena cobre o banner em altura, então numa tela estreita ela fica mais larga que a tela (o
 * banner tem até ~107vh de largura de cena). Usar junto com srcsetBanner; o preload do servidor
 * (utils/paginaServidor.js) usa o mesmo, para não baixar duas.
 */
export const SIZES_CENA = 'max(100vw, 107vh)'
/*
 * O pôster sem texto que vira o banner da Início no celular (BannerEscolhas.vue): a tela inteira
 * em pé. Celular comum (2×) fica no 780; o de 3× pega o original (os pôsteres do TMDB têm ~2000 px).
 */
export const srcsetPosterBanner = (caminho) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : `${BASE_IMAGEM}w500${caminho} 500w, ${BASE_IMAGEM}w780${caminho} 780w, ${BASE_IMAGEM}original${caminho} 2000w`)
/*
 * Imagens de episódio (stills) e cenas em cartões: 300, 500, 780 e a original (~1280–1920 px). O
 * TMDB também serve 500 e 780 para elas (antes só tinha 300 e a original aqui: o cartão de 320 px do
 * computador baixava a original, de 135 a 300 KB, onde a de 500 — ~24 KB — já fica nítida; a tela
 * retina, a de 780). O topo do episódio no computador continua chegando na original.
 */
export const srcsetCena = (caminho) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : `${BASE_IMAGEM}w300${caminho} 300w, ${BASE_IMAGEM}w500${caminho} 500w, ${BASE_IMAGEM}w780${caminho} 780w, ${BASE_IMAGEM}original${caminho} 1280w`)
