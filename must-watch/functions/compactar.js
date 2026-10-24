/*
 * Compacta as respostas das funções que o Hosting entrega como página (previaLink: o HTML dos
 * títulos, pessoas e estúdios; mapaDoSite: os sitemaps). O CDN do Hosting só compacta os arquivos
 * estáticos — o HTML da função chegava cru (~22 KB → ~6 KB em brotli). Com Vary: Accept-Encoding,
 * o CDN guarda uma cópia por tipo de compactação. A função só roda quando o CDN não tem a página,
 * então o custo de compactar (milissegundos) é pago uma vez por dia por endereço.
 *
 *   comCompactacao(req, res)  // antes dos res.send: o corpo em texto sai compactado
 *
 * Testes em tests/compactar.test.mjs.
 */
const zlib = require('node:zlib')

const MINIMO = 1024 // abaixo disso não compensa (respostas vazias de erro, por exemplo)

/* "gzip, deflate, br" → 'br' | 'gzip' | '' */
function metodoAceito(cabecalho = '') {
  const aceitos = new Set()
  for (const parte of String(cabecalho).toLowerCase().split(',')) {
    const [nome, ...params] = parte.split(';').map((t) => t.trim())
    const q = params.find((p) => p.startsWith('q='))
    if (nome && !(q && Number(q.slice(2)) === 0)) aceitos.add(nome)
  }
  if (aceitos.has('br')) return 'br'
  if (aceitos.has('gzip')) return 'gzip'
  return ''
}

function compactar(texto, metodo) {
  if (metodo === 'br') {
    return zlib.brotliCompressSync(texto, { params: {
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: Buffer.byteLength(texto),
    } })
  }
  return zlib.gzipSync(texto, { level: 9 })
}

function comCompactacao(req, res) {
  res.set('Vary', 'Accept-Encoding')
  const metodo = metodoAceito(req.headers?.['accept-encoding'])
  if (!metodo) return res
  const enviar = res.send.bind(res)
  res.send = (corpo) => {
    if (typeof corpo !== 'string' || corpo.length < MINIMO) return enviar(corpo)
    res.set('Content-Encoding', metodo)
    return enviar(compactar(corpo, metodo))
  }
  return res
}

module.exports = { comCompactacao, metodoAceito, compactar }
