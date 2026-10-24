/*
 * Espera o CSS do app entrar antes de montar (main.js). No build ele vem como preload que vira
 * stylesheet ao chegar (vite.config.js → estiloSemBloquear), para não travar a primeira pintura.
 * Pronto quando cada <link data-estilo-app> é stylesheet com a folha lida; erro ou demora (limite)
 * não seguram o app. No dev não há esses links: resolve na hora. Testes em tests/estilos-do-app.test.mjs.
 */
const LIMITE_MS = 4000

const pronto = (link) => link.rel === 'stylesheet' && Boolean(link.sheet)

function esperar(link, limite) {
  return new Promise((ok) => {
    const fim = () => {
      // o onload do HTML troca o rel; se ele não rodou (erro, CSP), troca aqui
      if (link.rel !== 'stylesheet') link.rel = 'stylesheet'
      if (pronto(link)) return ok()
      link.addEventListener('load', ok, { once: true })
    }
    link.addEventListener('load', fim, { once: true })
    link.addEventListener('error', ok, { once: true })
    setTimeout(ok, limite)
  })
}

export function estilosDoApp({ documento = globalThis.document, limite = LIMITE_MS } = {}) {
  const links = [...(documento?.querySelectorAll?.('link[data-estilo-app]') || [])]
  return Promise.all(links.filter((l) => !pronto(l)).map((l) => esperar(l, limite)))
}
