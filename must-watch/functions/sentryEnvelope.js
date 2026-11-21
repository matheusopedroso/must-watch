/*
 * O túnel do Sentry (/erros): confere o envelope antes de repassar. Sem dependência nenhuma, de
 * propósito: usado pela função tunelErros.js (Firebase) e pelo Cloudflare Worker (cloudflare/borda.js).
 * O corpo pode ser um Buffer (Node) ou um Uint8Array (Worker).
 */
const HOST_SENTRY = /^o\d+\.ingest\.(us|de)\.sentry\.io$/
const TAMANHO_MAXIMO = 200 * 1024 // o maior evento real fica bem abaixo disso

/* o envelope é texto: a primeira linha é um JSON com o DSN de origem */
function lerCabecalho(corpo) {
  const fim = corpo.indexOf(10) // "\n"
  if (fim <= 0) return null
  try { return JSON.parse(new TextDecoder().decode(corpo.subarray(0, fim))) } catch { return null }
}

/*
 * Valida o envelope e devolve para onde ele deve ser repassado, ou o código HTTP da recusa.
 * → { destino } | { recusa: <status> }
 */
function conferir(corpo) {
  if (!corpo?.length) return { recusa: 400 }
  if (corpo.length > TAMANHO_MAXIMO) return { recusa: 413 }

  const cabecalho = lerCabecalho(corpo)
  if (!cabecalho?.dsn) return { recusa: 400 }

  try {
    const dsn = new URL(cabecalho.dsn)
    const projeto = dsn.pathname.replace(/^\//, '')
    // só o nosso projeto: sem isto, qualquer um usaria o túnel para mandar evento ao Sentry alheio
    if (!HOST_SENTRY.test(dsn.host) || !/^\d+$/.test(projeto)) return { recusa: 400 }
    return { destino: `https://${dsn.host}/api/${projeto}/envelope/` }
  } catch { return { recusa: 400 } }
}

module.exports = { HOST_SENTRY, TAMANHO_MAXIMO, lerCabecalho, conferir }
