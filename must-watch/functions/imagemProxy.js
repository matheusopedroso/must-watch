/*
 * Ponte para as imagens do TMDB, só para a imagem de compartilhar.
 *
 * O `image.tmdb.org` não manda o cabeçalho de CORS. Desenhar uma imagem de lá no canvas
 * "suja" o canvas e o navegador recusa exportar o PNG — então o cartão saía sem a cena,
 * que é justamente a parte que faz a imagem valer a pena.
 *
 * Esta função devolve o mesmo byte da imagem, mas pela NOSSA origem, onde CORS não é problema.
 *
 * ─── Por que isso não vira dinheiro ───────────────────────────────────────────
 * 1. O app só chega aqui DEPOIS de tentar a imagem direto (services/cartaoImagem.js). Foto de
 *    dublador guardada no Firebase, por exemplo, já vem com CORS e nunca passa por aqui.
 * 2. O caminho de uma imagem do TMDB é imutável (o nome é um hash), então a resposta sai com
 *    cache de um ano para o CDN. A segunda pessoa que compartilhar o mesmo episódio é
 *    atendida pela borda do Firebase Hosting, sem acordar a função.
 * 3. `maxInstances` baixo: se algo der errado, o teto é conhecido.
 *
 * ─── Por que isto NÃO é um proxy aberto ───────────────────────────────────────
 * O host é fixo no código e o caminho tem de bater com o formato das imagens do TMDB
 * (/t/p/<tamanho>/<arquivo>). Nada que venha do pedido entra na URL sem passar por isso —
 * senão a função viraria um encaminhador de graça para o resto da internet.
 */
const TMDB_IMAGENS = 'https://image.tmdb.org'

/* /t/p/w1280/abc123.jpg — tamanho conhecido, nome sem barra, extensão de imagem */
const CAMINHO_VALIDO = /^\/t\/p\/(original|[wh]\d{2,4})\/[A-Za-z0-9._-]{8,64}\.(jpg|jpeg|png|webp|svg)$/i

/* devolve o caminho seguro, ou null (e aí a função responde 400 sem chamar ninguém) */
function caminhoDaImagem(bruto) {
  const semPrefixo = String(bruto || '').replace(/^\/img/, '')
  if (!CAMINHO_VALIDO.test(semPrefixo)) return null
  return semPrefixo
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onRequest } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')

  exports.imagemProxy = onRequest({
    ...REGION_OPTIONS,
    memory: '256MiB',
    timeoutSeconds: 20,
    maxInstances: 5,
    cors: true,
  }, async (req, res) => {
    /*
     * Erro NUNCA é guardado: um 404 ou 502 passageiro ficaria no cache do navegador e do CDN,
     * e a imagem continuaria falhando muito depois de o problema ter passado.
     */
    res.set('Cache-Control', 'no-store')

    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).send('')

    const caminho = caminhoDaImagem(req.path)
    if (!caminho) return res.status(400).send('')

    try {
      const r = await fetch(`${TMDB_IMAGENS}${caminho}`)
      if (!r.ok) return res.status(r.status === 404 ? 404 : 502).send('')
      const tipo = r.headers.get('content-type') || 'image/jpeg'
      const bytes = Buffer.from(await r.arrayBuffer())
      // o nome da imagem no TMDB é imutável: um ano na borda, uma semana no aparelho
      res.set('Cache-Control', 'public, max-age=604800, s-maxage=31536000, immutable')
      res.set('Content-Type', tipo)
      res.set('Access-Control-Allow-Origin', '*')
      return res.status(200).send(bytes)
    } catch (erro) {
      logger.warn(`Imagem: não deu para buscar ${caminho} (${erro.message})`)
      return res.status(502).send('')
    }
  })
}

module.exports = { registrar, caminhoDaImagem, CAMINHO_VALIDO }
