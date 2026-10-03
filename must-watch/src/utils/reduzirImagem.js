/*
 * Prepara a foto de uma pessoa no próprio navegador: corta em quadrado (centro,
 * puxando um pouco para cima, onde costuma estar o rosto), reduz e converte para WebP.
 * 256px em WebP fica em ~10–25 KB.
 */
export async function reduzirParaRetrato(arquivo, { lado = 256, qualidade = 0.85 } = {}) {
  if (!arquivo?.type?.startsWith('image/')) throw new Error('O arquivo não é uma imagem')
  const bitmap = await createImageBitmap(arquivo)
  const menor = Math.min(bitmap.width, bitmap.height)
  const x = (bitmap.width - menor) / 2
  const y = Math.max(0, (bitmap.height - menor) * 0.3) // fotos em pé: rosto fica na parte de cima
  const canvas = document.createElement('canvas')
  canvas.width = lado
  canvas.height = lado
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, x, y, menor, menor, 0, 0, lado, lado)
  bitmap.close?.()
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/webp', qualidade))
  if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador não gerou WebP')
  return blob
}
