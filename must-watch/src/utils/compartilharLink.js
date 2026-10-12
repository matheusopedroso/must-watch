/*
 * Compartilhar um link: a folha nativa do celular (navigator.share) e, sem ela, copiar o link.
 * Era o mesmo bloco em 7 telas, cada uma de um jeito — em duas (Pessoa, Episódio) o link era
 * copiado sem aviso nenhum, e a pessoa não sabia que tinha copiado.
 *
 * Devolve o que aconteceu, para quem chamou avisar (composables/useCompartilhar.js):
 *   'compartilhado'  a folha nativa abriu e a pessoa escolheu para onde mandar
 *   'cancelado'      a pessoa fechou a folha (não é erro)
 *   'copiado'        sem folha nativa (ou ela falhou): o link foi para a área de transferência
 *   'falhou'         nem uma coisa nem outra
 *
 * `meios` existe para o teste trocar o navegador por funções de mentira.
 * Testes em tests/compartilhar-link.test.mjs.
 */
export async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto)
      return
    } catch {
      // permissão negada (navegador embutido de app, aba sem foco): tenta o jeito antigo
    }
  }
  // navegador antigo / sem permissão: o jeito velho, com um campo escondido
  const area = document.createElement('textarea')
  area.value = texto
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw new Error('copy failed')
}

const meiosDoNavegador = () => ({
  compartilhar: typeof navigator !== 'undefined' && navigator.share ? (d) => navigator.share(d) : null,
  copiar: copiarTexto,
})

export async function compartilharLink({ titulo, texto, url }, meios = meiosDoNavegador()) {
  if (!url) return 'falhou'
  if (meios.compartilhar) {
    try {
      await meios.compartilhar({ title: titulo, ...(texto ? { text: texto } : {}), url })
      return 'compartilhado'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'
      // a folha falhou por outro motivo: ainda dá para copiar
    }
  }
  try {
    await meios.copiar(url)
    return 'copiado'
  } catch {
    return 'falhou'
  }
}
