/*
 * O compartilhar das telas (título, episódio, temporada, pessoa, estúdio, listas), com o aviso
 * certo para cada resultado. A decisão em si é utils/compartilharLink.js.
 *
 *   const compartilhar = useCompartilhar()
 *   compartilhar({ titulo, texto, url })   // url: o endereço da página, se não vier
 */
import { useUiStore } from '@/stores/ui'
import { compartilharLink } from '@/utils/compartilharLink'

export function useCompartilhar() {
  const ui = useUiStore()
  return async function compartilhar({ titulo, texto, url = window.location.href } = {}) {
    const resultado = await compartilharLink({ titulo, texto, url })
    if (resultado === 'copiado') ui.avisar('Link copiado ✓')
    else if (resultado === 'falhou') ui.avisar('Não foi possível compartilhar')
    return resultado
  }
}
