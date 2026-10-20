/*
 * Baixar e compartilhar uma imagem gerada no aparelho ({ blob, url }), com os avisos do app.
 * Usado no modal de compartilhar (components/ModalCartaoCompartilhar.vue) e em
 * Admin → Divulgação. "Compartilhar" só aparece onde o aparelho sabe compartilhar ARQUIVO
 * (no celular); no computador fica "Baixar".
 *
 *   const arquivo = useArquivoImagem(imagem, () => 'must-watch')   // imagem: ref({ blob, url } | null)
 *   arquivo.podeCompartilhar / arquivo.baixar() / arquivo.compartilhar(titulo)
 * Várias imagens de uma vez (o carrossel): `imagem` é uma lista e `nome` devolve uma lista de
 * nomes, na mesma ordem. Compartilhar manda todas juntas (no Instagram, viram um carrossel);
 * baixar baixa uma a uma.
 * Também serve para vídeo (Divulgação → Vídeos): o tipo e a extensão vêm do próprio blob (mp4/webm).
 */
import { computed, toValue } from 'vue'
import { useUiStore } from '@/stores/ui'

const EXTENSOES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/webm': 'webm' }
const extensaoDe = (tipo) => EXTENSOES[String(tipo || '').split(';')[0]] || 'png'

export function useArquivoImagem(imagem, nome) {
  const ui = useUiStore()
  // sempre listas por dentro: uma imagem só é uma lista de uma
  const imagens = () => [toValue(imagem)].flat().filter(Boolean)
  const nomes = () => {
    const n = toValue(nome)
    return imagens().map((img, i) => `${(Array.isArray(n) ? n[i] : n) || `must-watch-${i + 1}`}.${extensaoDe(img.blob?.type)}`)
  }

  const arquivos = computed(() => {
    const lista = imagens()
    const ns = nomes()
    return lista.map((img, i) => new File([img.blob], ns[i], { type: img.blob?.type || 'image/png' }))
  })
  const podeCompartilhar = computed(() => Boolean(arquivos.value.length && navigator.canShare?.({ files: arquivos.value })))

  async function compartilhar(titulo = 'Must Watch') {
    if (!arquivos.value.length) return
    try {
      await navigator.share({ files: arquivos.value, title: titulo })
    } catch (e) {
      if (e?.name === 'AbortError') return
      ui.avisar('Não foi possível compartilhar — tente baixar a imagem')
    }
  }

  async function baixar() {
    const lista = imagens()
    if (!lista.length) return
    const ns = nomes()
    for (const [i, img] of lista.entries()) {
      const a = document.createElement('a')
      a.href = img.url
      a.download = ns[i]
      a.click()
      // um respiro entre os arquivos: alguns navegadores ignoram vários cliques seguidos
      if (i < lista.length - 1) await new Promise((r) => setTimeout(r, 300))
    }
    const video = String(lista[0].blob?.type || '').startsWith('video/')
    ui.avisar(lista.length > 1 ? `${lista.length} imagens baixadas ✓` : video ? 'Vídeo baixado ✓' : 'Imagem baixada ✓')
  }

  return { podeCompartilhar, compartilhar, baixar }
}
