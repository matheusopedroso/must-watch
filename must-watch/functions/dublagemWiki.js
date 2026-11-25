/*
 * Dublagem Wiki (Fandom): a API não libera CORS para o navegador,
 * então o app busca por aqui. Só admin e editores ativos, e só o que o importador usa:
 *   buscar (páginas), pagina (wikitexto), imagem (link do arquivo), audio (só admin: a amostra
 *   de voz em base64) e categoria (os títulos, de 50 em 50)
 * Registrado pelo index.js (registrar), com o Firestore (para conferir se o editor está ativo).
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { USER_AGENT, adminRequired, authRequired, ehAdmin } = require('./comum')
const { editorAtivoRequired } = require('./editores')

let db // o Firestore, que chega pelo registrar

const DUBLAGEM_WIKI_API = 'https://dublagem.fandom.com/api.php'
// o tanto de um áudio que vem para o app: o começo basta (o corte é de 20 s; 4 MB ≈ 23 s de wav estéreo em CD, minutos de mp3)
const LIMITE_AUDIO = 4 * 1024 * 1024

async function consultarDublagemWiki(params) {
  const url = new URL(DUBLAGEM_WIKI_API)
  Object.entries({ format: 'json', ...params }).forEach(([k, v]) => url.searchParams.set(k, v))
  let resposta
  try {
    resposta = await fetch(url, { headers: { accept: 'application/json', 'user-agent': USER_AGENT } })
  } catch (erro) {
    console.error('[dublagemWiki] falha de rede ao chamar a wiki:', erro?.message || erro)
    throw new HttpsError('unavailable', 'Não foi possível conectar à wiki.')
  }
  const texto = await resposta.text()
  if (!resposta.ok) {
    // registra o motivo para aparecer nos logs da função (ex.: 403 do Cloudflare)
    console.error('[dublagemWiki] wiki respondeu', resposta.status, {
      servidor: resposta.headers.get('server'),
      cfRay: resposta.headers.get('cf-ray'),
      inicio: texto.slice(0, 300),
    })
    throw new HttpsError('unavailable', `A wiki respondeu ${resposta.status}.`)
  }
  let dados
  try {
    dados = JSON.parse(texto)
  } catch {
    console.error('[dublagemWiki] resposta não é JSON:', texto.slice(0, 300))
    throw new HttpsError('unavailable', 'A wiki devolveu uma resposta inesperada.')
  }
  if (dados?.error) throw new HttpsError('not-found', dados.error.info || 'Página não encontrada na wiki.')
  return dados
}

function registrar(exports, { db: banco, REGION_OPTIONS }) {
  db = banco

  exports.dublagemWiki = onCall({ ...REGION_OPTIONS, timeoutSeconds: 30 }, async (request) => {
    const uid = authRequired(request)
    // o editor também lê a wiki (só leitura: gravar passa por salvarDublagemEditor, em editores.js);
    // sem a claim, nem lê o banco
    if (!ehAdmin(request)) {
      const mensagem = 'Só administradores e editores podem importar dublagens.'
      if (request.auth.token?.editor !== true) throw new HttpsError('permission-denied', mensagem)
      await editorAtivoRequired(db, uid, { mensagem })
    }

    const acao = String(request.data?.acao || '')
    if (acao === 'buscar') {
      const termo = String(request.data?.termo || '').trim().slice(0, 200)
      if (termo.length < 2) return { paginas: [] }
      const dados = await consultarDublagemWiki({
        action: 'query', list: 'search', srsearch: termo, srlimit: '8', srnamespace: '0',
      })
      return { paginas: (dados?.query?.search || []).map((r) => String(r.title)) }
    }

    if (acao === 'pagina') {
      const titulo = String(request.data?.titulo || '').trim().slice(0, 300)
      if (!titulo) throw new HttpsError('invalid-argument', 'Informe o título da página.')
      const dados = await consultarDublagemWiki({ action: 'parse', page: titulo, prop: 'wikitext', redirects: '1' })
      return {
        titulo: String(dados?.parse?.title || titulo),
        wikitexto: String(dados?.parse?.wikitext?.['*'] ?? ''),
        pageid: Number(dados?.parse?.pageid) || null, // número fixo da página
        revid: Number(dados?.parse?.revid) || null,   // edição lida
      }
    }

    if (acao === 'imagem') {
      const arquivo = String(request.data?.arquivo || '').trim().replace(/^(Arquivo|File):/i, '').slice(0, 300)
      if (!arquivo) throw new HttpsError('invalid-argument', 'Informe o arquivo.')
      const dados = await consultarDublagemWiki({ action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url' })
      const pagina = Object.values(dados?.query?.pages || {})[0]
      return { url: pagina?.imageinfo?.[0]?.url || null }
    }

    /*
     * O áudio de uma amostra de voz (quadro "Amostras de Voz" da página do dublador): o servidor de
     * arquivos da Fandom não libera o navegador de outro site (CORS) e recusa quem não vem da própria
     * wiki, então só o admin baixa por aqui, com a wiki como origem. Só arquivos de áudio da Dublagem
     * Wiki. Arquivo grande (wav longo, mp3 de vários minutos) não é recusado: vem só o começo, até
     * LIMITE_AUDIO — o app corta os primeiros segundos mesmo (utils/amostrasVoz.js → MAX_DURACAO_WIKI),
     * e mp3/ogg/wav cortados no meio ainda tocam até onde chegaram.
     * → { base64, tipo, parcial }; quem converte para mp3 e guarda é o app (services/amostrasDaWiki.js).
     */
    if (acao === 'audio') {
      adminRequired(request)
      const arquivo = String(request.data?.arquivo || '').trim().replace(/^(Arquivo|File):/i, '').slice(0, 300)
      if (!/\.(ogg|oga|mp3|wav|m4a|flac|opus)$/i.test(arquivo)) throw new HttpsError('invalid-argument', 'Arquivo de áudio inválido.')
      const dados = await consultarDublagemWiki({ action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url|size' })
      const info = Object.values(dados?.query?.pages || {})[0]?.imageinfo?.[0]
      const url = info?.url ? new URL(info.url) : null
      if (!url || url.hostname !== 'static.wikia.nocookie.net' || !url.pathname.startsWith('/dublagem/')) throw new HttpsError('not-found', 'O arquivo não está na wiki.')
      const grande = Number(info.size) > LIMITE_AUDIO
      let resposta
      try {
        resposta = await fetch(url, {
          headers: {
            'user-agent': USER_AGENT, referer: 'https://dublagem.fandom.com/', accept: 'audio/*,application/ogg,*/*',
            // só o começo do arquivo grande (a Fandom aceita o pedido por partes: responde 206)
            ...(grande ? { range: `bytes=0-${LIMITE_AUDIO - 1}` } : {}),
          },
          signal: AbortSignal.timeout(20_000),
        })
      } catch (erro) {
        console.error('[dublagemWiki] falha ao baixar o áudio:', erro?.message || erro)
        throw new HttpsError('unavailable', 'Não foi possível baixar o áudio da wiki.')
      }
      const tipo = String(resposta.headers.get('content-type') || '')
      if (!resposta.ok || !/^(audio\/|application\/ogg)/i.test(tipo)) {
        console.error('[dublagemWiki] áudio recusado', resposta.status, tipo, resposta.headers.get('cf-ray'))
        throw new HttpsError('unavailable', `A wiki respondeu ${resposta.status} ao baixar o áudio.`)
      }
      const bytes = await lerAte(resposta, LIMITE_AUDIO)
      return { base64: bytes.toString('base64'), tipo, parcial: grande || bytes.length >= LIMITE_AUDIO }
    }

    if (acao === 'categoria') {
      const categoria = String(request.data?.categoria || '').trim().replace(/^Categoria:/i, '').slice(0, 200)
      if (!categoria) throw new HttpsError('invalid-argument', 'Informe a categoria.')
      const params = {
        action: 'query', list: 'categorymembers', cmtitle: `Categoria:${categoria}`,
        cmlimit: '50', cmnamespace: '0', cmtype: 'page',
      }
      if (request.data?.continuar) params.cmcontinue = String(request.data.continuar).slice(0, 300)
      else if (request.data?.aPartirDe) params.cmstartsortkeyprefix = String(request.data.aPartirDe).slice(0, 200)
      const dados = await consultarDublagemWiki(params)
      // erro da wiki (cursor vencido…) não é "a categoria acabou": o app pausa e tenta de novo
      if (dados?.error || !dados?.query) throw new HttpsError('unavailable', `A wiki recusou a lista (${dados?.error?.code || 'sem resposta'}).`)
      const membros = dados.query.categorymembers || []
      return {
        titulos: membros.map((p) => String(p.title)),
        pageids: membros.map((p) => Number(p.pageid) || null),
        continuar: dados?.continue?.cmcontinue || null,
      }
    }

    throw new HttpsError('invalid-argument', 'Ação desconhecida.')
  })
}

/* o corpo da resposta até `limite` bytes (se o servidor ignorar o pedido por partes, para de ler ali) */
async function lerAte(resposta, limite) {
  if (!resposta.body?.getReader) return Buffer.from(await resposta.arrayBuffer()).subarray(0, limite)
  const leitor = resposta.body.getReader()
  const pedacos = []
  let total = 0
  while (total < limite) {
    const { done, value } = await leitor.read()
    if (done) break
    pedacos.push(Buffer.from(value))
    total += value.length
  }
  leitor.cancel().catch(() => {})
  return Buffer.concat(pedacos).subarray(0, limite)
}

module.exports = { registrar }
