/*
 * Entrega um arquivo gerado no navegador: no iPhone, a folha de compartilhar (o download direto
 * some no Safari); no resto, o download comum. Usado por Ajustes → Baixar meus dados e Admin → Análise.
 *   → 'compartilhado' | 'baixado' | 'cancelado'
 */
const doIphone = () => typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent)

export async function baixarArquivo(conteudo, nome, tipo, { titulo = nome } = {}) {
  const arquivo = new File([conteudo], nome, { type: tipo })
  if (doIphone() && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: titulo })
      return 'compartilhado'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'
      throw e
    }
  }
  const url = URL.createObjectURL(arquivo)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'baixado'
}
