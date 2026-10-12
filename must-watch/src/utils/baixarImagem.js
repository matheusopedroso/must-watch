/*
 * Baixa (e decodifica) uma imagem antes de ela entrar na tela, para não piscar.
 * Resolve quando carrega, quando falha ou — com `teto` — depois de `teto` ms, o que vier antes.
 *
 *   await baixarImagem(url)                                   // só a URL
 *   await baixarImagem({ src, srcset, sizes }, ESPERA_MAX)    // a MESMA escolha do <img> (aproveita o cache)
 */
export function baixarImagem(url, teto = 0) {
  const pronta = new Promise((ok) => {
    const img = new Image()
    img.onload = img.onerror = () => ok()
    if (url?.sizes) img.sizes = url.sizes
    if (url?.srcset) img.srcset = url.srcset
    img.src = url?.src || url
    img.decode?.().then(ok, ok)
  })
  return teto ? Promise.race([pronta, new Promise((ok) => setTimeout(ok, teto))]) : pronta
}
