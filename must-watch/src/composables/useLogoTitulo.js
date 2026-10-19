/*
 * A logo do título no topo da página (DetalhesView): a primeira das candidatas (midia.logos,
 * escolhidas em utils/logoTitulo.js) que aparece no fundo escuro. Enquanto mede, ou se nenhuma
 * servir, fica o nome em texto. O código da medida (canvas) só baixa quando há logo para medir.
 *
 *   const { logo, logoFalhou } = useLogoTitulo(midia)   // logo: caminho do TMDB ou null
 */
import { ref, watch } from 'vue'

export function useLogoTitulo(midia) {
  const logo = ref(null)
  watch(() => [midia.value?.chave, (midia.value?.logos || []).join('|')], async ([chave, lista]) => {
    logo.value = null
    if (!lista) return
    try {
      const { primeiraLogoLegivel } = await import('@/services/logoTitulo')
      const caminho = await primeiraLogoLegivel(lista.split('|'))
      if (midia.value?.chave === chave) logo.value = caminho
    } catch { /* fica o nome em texto */ }
  }, { immediate: true })
  // a imagem grande não carregou: volta o nome
  const logoFalhou = () => { logo.value = null }
  return { logo, logoFalhou }
}
