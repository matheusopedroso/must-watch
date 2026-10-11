/*
 * A foto do perfil, preparada no próprio aparelho antes de sair dele.
 *
 * Por que não o Firebase Storage: a foto vira uma data URL de ~8 kB e viaja dentro do
 * documento de configurações que o app JÁ lê na abertura. Storage traria um bucket novo,
 * regras novas, uma segunda ida ao servidor para desenhar o avatar e um arquivo órfão a
 * cada troca. Para um quadrado de 192 px, não compensa.
 *
 * O que acontece com o arquivo que a pessoa escolhe:
 *   1. corte quadrado pelo meio (a parte de cima da imagem é onde costuma estar o rosto);
 *   2. redução para LADO px;
 *   3. WebP com qualidade QUALIDADE (JPEG onde o navegador não fizer WebP);
 *   4. se ainda passar de TAMANHO_MAXIMO, tenta de novo com menos qualidade.
 *
 * A conta do corte está em `recorteQuadrado`, separada e testada (tests/perfil.test.mjs);
 * o resto depende de <canvas> e só roda no navegador.
 */
export const LADO = 192
export const QUALIDADE = 0.72
export const TAMANHO_MAXIMO = 60 * 1024 // na data URL; acima disso o documento começa a pesar
export const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
export const ARQUIVO_MAXIMO = 12 * 1024 * 1024 // o que entra; o que sai é sempre pequeno

/*
 * Qual pedaço da imagem vira o quadrado. Largura e altura iguais → tudo. Mais larga →
 * centro. Mais alta → o terço de cima, não o centro: numa foto de corpo inteiro o centro
 * pega a barriga, e um pouco acima do meio pega o rosto.
 */
export function recorteQuadrado(largura, altura) {
  const lado = Math.min(largura, altura)
  if (largura >= altura) return { x: Math.round((largura - lado) / 2), y: 0, lado }
  return { x: 0, y: Math.round((altura - lado) * 0.25), lado }
}

const carregarImagem = (arquivo) => new Promise((pronto, falhou) => {
  const url = URL.createObjectURL(arquivo)
  const img = new Image()
  img.onload = () => { URL.revokeObjectURL(url); pronto(img) }
  img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('imagem ilegível')) }
  img.src = url
})

/*
 * Devolve a data URL pronta, ou lança um Error cuja mensagem já serve para mostrar à pessoa.
 */
export async function prepararFotoDePerfil(arquivo) {
  if (!arquivo) throw new Error('Nenhuma imagem escolhida.')
  if (!TIPOS_ACEITOS.includes(arquivo.type)) throw new Error('Escolha uma imagem (JPG, PNG, WebP ou GIF).')
  if (arquivo.size > ARQUIVO_MAXIMO) throw new Error('Essa imagem é grande demais. Tente uma com menos de 12 MB.')

  const img = await carregarImagem(arquivo)
  const { x, y, lado } = recorteQuadrado(img.naturalWidth, img.naturalHeight)
  if (!lado) throw new Error('Não deu para ler essa imagem.')

  const tela = document.createElement('canvas')
  tela.width = LADO
  tela.height = LADO
  const pincel = tela.getContext('2d')
  pincel.imageSmoothingQuality = 'high'
  pincel.drawImage(img, x, y, lado, lado, 0, 0, LADO, LADO)

  const webp = tela.toDataURL('image/webp', QUALIDADE)
  // navegador sem WebP devolve PNG disfarçado: nesse caso, JPEG
  let saida = webp.startsWith('data:image/webp') ? webp : tela.toDataURL('image/jpeg', QUALIDADE)
  if (saida.length > TAMANHO_MAXIMO) {
    const tipo = saida.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'
    saida = tela.toDataURL(tipo, 0.5)
  }
  if (saida.length > TAMANHO_MAXIMO) throw new Error('Não deu para deixar essa imagem leve o bastante. Tente outra.')
  return saida
}
