/*
 * Prepara a foto de uma pessoa no próprio navegador: reduz SEM cortar (mantém a proporção) e
 * converte para WebP. O limite cobre o maior uso, a foto em pé da página da pessoa (220×330 na
 * tela, o dobro em tela retina — assets/paginas/_pessoa.scss); os avatares redondos recortam
 * sozinhos (object-fit: cover). Foto menor que o limite não é ampliada. Fica em ~25–60 KB.
 */
export const LIMITE_FOTO = { largura: 440, altura: 660 }
/* logo de estúdio: quadrado de até 480 (a página do estúdio mostra ~220px; o WebP mantém a transparência) */
export const LIMITE_LOGO = { largura: 480, altura: 480 }

/* o tamanho final: cabe no limite, mantém a proporção e nunca amplia */
export function tamanhoReduzido(largura, altura, limite = LIMITE_FOTO) {
  const escala = Math.min(1, limite.largura / largura, limite.altura / altura)
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) }
}

export async function reduzirParaRetrato(arquivo, { limite = LIMITE_FOTO, qualidade = 0.85 } = {}) {
  if (!arquivo?.type?.startsWith('image/')) throw new Error('O arquivo não é uma imagem')
  const bitmap = await createImageBitmap(arquivo)
  const { largura, altura } = tamanhoReduzido(bitmap.width, bitmap.height, limite)
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, largura, altura)
  bitmap.close?.()
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/webp', qualidade))
  if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador não gerou WebP')
  return blob
}
