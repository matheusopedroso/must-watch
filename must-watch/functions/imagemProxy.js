/*
 * Ponte para as imagens que o app desenha no canvas (imagem de compartilhar, cartões e vídeos de
 * divulgação): TMDB, a Dublagem Wiki e as fotos que o admin enviou para o Storage.
 *
 * O `image.tmdb.org` não manda o cabeçalho de CORS. Desenhar uma imagem de lá no canvas
 * "suja" o canvas e o navegador recusa exportar o PNG — então o cartão saía sem a cena,
 * que é justamente a parte que faz a imagem valer a pena.
 *
 * Esta função devolve o mesmo byte da imagem, mas pela NOSSA origem, onde CORS não é problema.
 * O mesmo vale para as fotos da wiki (static.wikia.nocookie.net, sem CORS) e para as do Storage
 * (o bucket não tem CORS configurado): sem a ponte, o cartão e o vídeo saíam só com a inicial.
 *   /img/t/p/<tamanho>/<arquivo>          → image.tmdb.org
 *   /img/wiki/<wiki>/images/a/ab/<arquivo> → static.wikia.nocookie.net (só ?cb= e ?path-prefix=)
 *   /img/fs/pessoas/<id>.webp              → o Storage do projeto, pelo Admin SDK (nada de URL de fora)
 *   /img/fs/personagens/<hash>.webp        (o rosto do personagem, copiado da wiki)
 *   /img/fs/previas/ator/<id>.jpg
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
 * O host é fixo no código e o caminho tem de bater com o formato das imagens de cada origem.
 * Nada que venha do pedido entra na URL sem passar por isso — senão a função viraria um
 * encaminhador de graça para o resto da internet. No Storage, só as duas pastas de imagem pública.
 */
const TMDB_IMAGENS = 'https://image.tmdb.org'
// a wiki (Fandom) recusa o pedido com o User-Agent padrão do Node ("node"), como o Trakt:
// sem ele, toda foto da wiki voltava 502 (e a cópia para o Storage, utils/fotoDaWiki.js, falhava)
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch.com.br; contato@mustwatch.com.br)'
// e o CDN da wiki recusa (403) quem não vem da própria wiki (proteção contra hotlink): o pedido leva
// o Referer dela. Testado: sem ele, 403; com ele, 200 (scripts/copiarFotosWiki.cjs faz o mesmo).
const REFERER_WIKI = 'https://dublagem.fandom.com/'

/* /t/p/w1280/abc123.jpg — tamanho conhecido, nome sem barra, extensão de imagem */
const CAMINHO_VALIDO = /^\/t\/p\/(original|[wh]\d{2,4})\/[A-Za-z0-9._-]{8,64}\.(jpg|jpeg|png|webp|svg)$/i

/* devolve o caminho seguro, ou null (e aí a função responde 400 sem chamar ninguém) */
function caminhoDaImagem(bruto) {
  const semPrefixo = String(bruto || '').replace(/^\/img/, '')
  if (!CAMINHO_VALIDO.test(semPrefixo)) return null
  return semPrefixo
}

/* ─── a wiki ─── */
const WIKI_IMAGENS = 'https://static.wikia.nocookie.net'
// /dublagem/images/a/ab/Nome_da_Foto.jpg[/revision/latest[/scale-to-width-down/300]]
const CAMINHO_WIKI = /^\/[a-z0-9-]{2,40}\/images\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#\\]{1,200}\.(jpe?g|png|webp|gif)(\/revision\/latest(\/(scale-to-width-down|scale-to-width|thumbnail)\/\d{1,4})?)?$/i
const PARAMETROS_WIKI = { cb: /^\d{1,20}$/, 'path-prefix': /^[a-z-]{2,10}$/ }

/* ─── o Storage do projeto (só as pastas de imagem com leitura aberta) ─── */
// personagens/: o rosto do personagem copiado da wiki (o mosaico da voz, Divulgação → Mosaico)
const CAMINHO_STORAGE = /^(pessoas\/[A-Za-z0-9._%-]{1,120}\.webp|personagens\/[A-Za-z0-9._%-]{1,120}\.webp|previas\/ator\/[A-Za-z0-9._%-]{1,120}\.jpg)$/

/*
 * De onde vem a imagem pedida → { tipo: 'tmdb', caminho } | { tipo: 'wiki', url } | { tipo: 'fs', objeto } | null
 *   caminho: o req.path (com ou sem o /img); query: o req.query
 */
function origemDaImagem(bruto, query = {}) {
  const tmdb = caminhoDaImagem(bruto)
  if (tmdb) return { tipo: 'tmdb', caminho: tmdb }
  const semPrefixo = String(bruto || '').replace(/^\/img/, '')
  if (semPrefixo.includes('..')) return null
  if (semPrefixo.startsWith('/wiki/')) {
    const caminho = semPrefixo.slice('/wiki'.length)
    if (!CAMINHO_WIKI.test(caminho)) return null
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(query || {})) {
      if (!PARAMETROS_WIKI[k] || typeof v !== 'string' || !PARAMETROS_WIKI[k].test(v)) continue
      params.set(k, v)
    }
    const busca = params.toString()
    return { tipo: 'wiki', url: `${WIKI_IMAGENS}${caminho}${busca ? `?${busca}` : ''}` }
  }
  if (semPrefixo.startsWith('/fs/')) {
    const objeto = semPrefixo.slice('/fs/'.length)
    return CAMINHO_STORAGE.test(objeto) ? { tipo: 'fs', objeto } : null
  }
  return null
}

const TIPOS_DE_IMAGEM = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' }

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

    const origem = origemDaImagem(req.path, req.query)
    if (!origem) return res.status(400).send('')

    try {
      let bytes
      let tipo
      if (origem.tipo === 'fs') {
        // pelo Admin SDK: não depende de token nem do CORS do bucket
        const { getStorage } = require('firebase-admin/storage')
        const arquivo = getStorage().bucket().file(decodeURIComponent(origem.objeto))
        const [existe] = await arquivo.exists()
        if (!existe) return res.status(404).send('')
        ;[bytes] = await arquivo.download()
        tipo = TIPOS_DE_IMAGEM[origem.objeto.split('.').pop().toLowerCase()] || 'image/jpeg'
      } else {
        const r = await fetch(origem.tipo === 'tmdb' ? `${TMDB_IMAGENS}${origem.caminho}` : origem.url, {
          headers: {
            'user-agent': USER_AGENT,
            accept: 'image/avif,image/webp,image/*;q=0.8',
            ...(origem.tipo === 'wiki' ? { referer: REFERER_WIKI } : {}),
          },
        })
        if (!r.ok) {
          // o motivo vai para o log da função (ex.: 403 do CDN da wiki); 404 é só a imagem que não existe
          if (r.status !== 404) logger.warn(`Imagem: ${origem.tipo} respondeu ${r.status} para ${req.path}`, { servidor: r.headers.get('server') })
          return res.status(r.status === 404 ? 404 : 502).send('')
        }
        tipo = r.headers.get('content-type') || 'image/jpeg'
        if (!tipo.startsWith('image/')) {
          logger.warn(`Imagem: ${origem.tipo} devolveu ${tipo} (não é imagem) para ${req.path}`)
          return res.status(502).send('')
        }
        bytes = Buffer.from(await r.arrayBuffer())
      }
      /*
       * TMDB e wiki: o endereço muda quando a imagem muda (hash no nome, ?cb=) → um ano na borda.
       * Storage: o app manda ?v= a cada envio; sem ele, 1 dia (a foto pode ser trocada no mesmo caminho).
       */
      const versionada = origem.tipo !== 'fs' || Boolean(req.query?.v)
      res.set('Cache-Control', versionada ? 'public, max-age=604800, s-maxage=31536000, immutable' : 'public, max-age=3600, s-maxage=86400')
      res.set('Content-Type', tipo)
      res.set('Access-Control-Allow-Origin', '*')
      return res.status(200).send(bytes)
    } catch (erro) {
      logger.warn(`Imagem: não deu para buscar ${req.path} (${erro.message})`)
      return res.status(502).send('')
    }
  })
}

module.exports = { registrar, caminhoDaImagem, origemDaImagem, CAMINHO_VALIDO }
