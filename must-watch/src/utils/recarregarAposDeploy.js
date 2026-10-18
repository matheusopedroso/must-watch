/*
 * Deploy novo com a aba antiga aberta: o app pede um arquivo (tela ou CSS) que já não existe
 * no servidor ("Unable to preload CSS", "Failed to fetch dynamically imported module"). A saída
 * é recarregar a página, que vem com os arquivos novos — uma vez só: se em 1 minuto falhar de
 * novo, o problema é outro (sem rede, por exemplo) e o erro segue para o Sentry.
 * Ligado no main.js (vite:preloadError e router.onError). Testes em tests/recarregar-apos-deploy.test.mjs.
 */
export const CHAVE_RECARGA = 'mustwatch:recarregou-deploy'
const JANELA_MS = 60_000

export const ehArquivoDeDeployAntigo = (erro) =>
  /Unable to preload CSS|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i
    .test(String(erro?.message || erro || ''))

/* recarrega (no destino, se houver) e devolve true; ou false, se já recarregou há pouco */
export function recarregarUmaVez(destino = null, { agora = Date.now(), armazenamento = globalThis.sessionStorage, ir = (url) => globalThis.location.assign(url) } = {}) {
  try {
    const ultima = Number(armazenamento?.getItem(CHAVE_RECARGA) || 0)
    if (ultima && agora - ultima < JANELA_MS) return false
    armazenamento?.setItem(CHAVE_RECARGA, String(agora))
  } catch { /* sem armazenamento: recarrega mesmo assim (uma vez por carga da página) */ }
  ir(destino || globalThis.location.href)
  return true
}
