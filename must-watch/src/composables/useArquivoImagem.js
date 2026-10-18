/*
 * Baixar e compartilhar uma imagem gerada no aparelho ({ blob, url }), com os avisos do app.
 * Usado no modal de compartilhar (components/ModalCartaoCompartilhar.vue) e em
 * Admin → Divulgação. "Compartilhar" só aparece onde o aparelho sabe compartilhar ARQUIVO
 * (no celular); no computador fica "Baixar".
 *
 *   const arquivo = useArquivoImagem(imagem, () => 'must-watch')   // imagem: ref({ blob, url } | null)
 *   arquivo.podeCompartilhar / arquivo.baixar() / arquivo.compartilhar(titulo)
 */
import { computed, toValue } from 'vue'
import { useUiStore } from '@/stores/ui'

export function useArquivoImagem(imagem, nome) {
  const ui = useUiStore()
  const nomeDoArquivo = () => `${toValue(nome) || 'must-watch'}.png`

  const arquivo = computed(() => {
    const img = toValue(imagem)
    return img ? new File([img.blob], nomeDoArquivo(), { type: 'image/png' }) : null
  })
  const podeCompartilhar = computed(() => Boolean(arquivo.value && navigator.canShare?.({ files: [arquivo.value] })))

  async function compartilhar(titulo = 'Must Watch') {
    if (!arquivo.value) return
    try {
      await navigator.share({ files: [arquivo.value], title: titulo })
    } catch (e) {
      if (e?.name === 'AbortError') return
      ui.avisar('Não foi possível compartilhar — tente baixar a imagem')
    }
  }

  function baixar() {
    const img = toValue(imagem)
    if (!img) return
    const a = document.createElement('a')
    a.href = img.url
    a.download = nomeDoArquivo()
    a.click()
    ui.avisar('Imagem baixada ✓')
  }

  return { podeCompartilhar, compartilhar, baixar }
}
