/*
 * A logo do título no topo da página (DetalhesView): a primeira das candidatas (midia.logos,
 * escolhidas em utils/logoTitulo.js) que aparece no fundo escuro. Enquanto mede, ou se nenhuma
 * servir, fica o nome em texto. O código da medida (canvas) só baixa quando há logo para medir.
 *
 *   const { logo, logoFalhou } = useLogoTitulo(midia, () => usaLogo)   // logo: caminho do TMDB ou null
 * Com `ativo` falso (Perfil → Aparência → "Nome do título": Texto), nem mede: fica o nome.
 */
import { ref, watch } from 'vue'

export function useLogoTitulo(midia, ativo = () => true) {
  const logo = ref(null)
  watch(() => [midia.value?.chave, (midia.value?.logos || []).join('|'), ativo()], async ([chave, lista, ligado]) => {
    logo.value = null
    if (!lista || !ligado) return
    try {
      const { primeiraLogoLegivel } = await import('@/services/logoTitulo')
      const caminho = await primeiraLogoLegivel(lista.split('|'))
      if (midia.value?.chave === chave && ativo()) logo.value = caminho
    } catch { /* fica o nome em texto */ }
  }, { immediate: true })
  // a imagem grande não carregou: volta o nome
  const logoFalhou = () => { logo.value = null }
  return { logo, logoFalhou }
}
