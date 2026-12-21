/*
 * O Cloudflare Worker do Must Watch ("a borda"): responde, no próprio Cloudflare, as rotas que antes
 * acordavam uma função do Firebase a cada pedido. O plano grátis do Workers dá 100 mil pedidos por
 * dia sem custo; o Firebase cobra o tempo de cada função ligada (2026-11: R$ 31 num mês).
 *
 *   /erros   o túnel do Sentry (antes: functions/tunelErros.js)
 *   /img/*   a ponte de imagens do canvas (antes: functions/imagemProxy.js), com o cache da borda
 *   /dados/indices/*  os índices abertos, lidos do Firestore e guardados 1 hora aqui — cada visitante
 *                     deixa de gastar uma leitura do banco (src/utils/dadosPublicos.js)
 *   /dados/dublanet/* a página de um tópico do DubLanet, guardada 30 dias (o fórum cai com frequência)
 *   /dados/doc/*      os documentos das páginas abertas (dublagem da obra, índice do dublador e do ator,
 *                     complemento da pessoa) e /dados/estudio/* (o resumo do estúdio): a resposta da REST
 *                     como veio, guardada 1 hora (etapa 2)
 *
 * As regras são as mesmas das funções (functions/sentryEnvelope.js e functions/imagemOrigem.js,
 * importadas daqui): mudou lá, muda aqui. As funções do Firebase continuam publicadas como reserva —
 * se o Worker sair do ar (ou a rota for removida), o pedido volta a cair no Firebase Hosting.
 *   /api/v1/*         a API privada da dublagem (apiDublagem): com chave, no formato do TMDB
 * Publicação: o CI (wrangler deploy, com CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID). Rotas: wrangler.toml.
 * Testes: tests/borda-cloudflare.test.mjs.
 */
import sentry from '../functions/sentryEnvelope.js'
import imagens from '../functions/imagemOrigem.js'
import {
  VALIDADE_AUSENTE, VALIDADE_DOCUMENTO, VALIDADE_INDICE, VALIDADE_NAVEGADOR,
  camposDoFirestore, TOKEN_DE_PAGINA, documentoDoCaminho, dubladorDasPartes, enderecoDasPartes, enderecoDasPartesDoDublador, enderecoFirestore, estudioDoCaminho, indiceDoCaminho, respostaDaBorda,
} from '../src/utils/dadosPublicos.js'
import { dublagemParaApi } from '../src/utils/dublagemParaApi.js'
import { dubladorParaApi } from '../src/utils/dubladorParaApi.js'
import { consultaValida, resultadoDaBusca } from '../src/utils/buscaDaApi.js'

const { conferir } = sentry
const { TMDB_IMAGENS, USER_AGENT, REFERER_WIKI, origemDaImagem, TIPOS_DE_IMAGEM } = imagens

// o bucket do Storage: as pastas de imagem pública (storage.rules) se leem sem token
const BUCKET = 'filmtoday-1276.firebasestorage.app'

const vazio = (status, extra = {}) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...extra } })

/* /erros: confere o envelope e repassa ao Sentry; 200 sempre que o envelope é nosso (o app não espera nada) */
export async function tunelDoSentry(request, { buscar = fetch } = {}) {
  if (request.method !== 'POST') return vazio(405)
  const corpo = new Uint8Array(await request.arrayBuffer())
  const { destino, recusa } = conferir(corpo)
  if (recusa) return vazio(recusa)
  try {
    await buscar(destino, { method: 'POST', headers: { 'content-type': 'application/x-sentry-envelope' }, body: corpo })
  } catch { /* falhar em silêncio: o coletor de erros não pode virar um erro */ }
  return vazio(200)
}

/* o endereço de fora de cada origem (o Storage pela API pública do Firebase, sem token) */
export function enderecoDaOrigem(origem) {
  if (origem.tipo === 'tmdb') return `${TMDB_IMAGENS}${origem.caminho}`
  if (origem.tipo === 'wiki') return origem.url
  return `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(decodeURIComponent(origem.objeto))}?alt=media`
}

/*
 * /img/*: a mesma imagem, pela nossa origem (o canvas não aceita imagem de fora sem CORS).
 * TMDB e wiki mudam de endereço quando a imagem muda → um ano; Storage com ?v= também; sem ?v=, um dia.
 * Erro nunca é guardado (um 502 passageiro ficaria preso no cache).
 */
export async function ponteDeImagens(request, { buscar = fetch, cache = globalThis.caches?.default, esperar = () => {} } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return vazio(405)
  const url = new URL(request.url)
  const origem = origemDaImagem(url.pathname, Object.fromEntries(url.searchParams))
  if (!origem) return vazio(400)

  const chave = new Request(url.toString(), { method: 'GET' })
  const guardada = await cache?.match(chave)
  if (guardada) return guardada

  let r
  try {
    r = await buscar(enderecoDaOrigem(origem), {
      headers: {
        'user-agent': USER_AGENT,
        accept: 'image/avif,image/webp,image/*;q=0.8',
        ...(origem.tipo === 'wiki' ? { referer: REFERER_WIKI } : {}),
      },
    })
  } catch {
    return vazio(502)
  }
  if (!r.ok) return vazio(r.status === 404 ? 404 : 502)
  const tipoDoArquivo = origem.tipo === 'fs' ? TIPOS_DE_IMAGEM[origem.objeto.split('.').pop().toLowerCase()] : null
  const tipo = tipoDoArquivo || r.headers.get('content-type') || 'image/jpeg'
  if (!tipo.startsWith('image/')) return vazio(502)

  const versionada = origem.tipo !== 'fs' || url.searchParams.has('v')
  const resposta = new Response(r.body, {
    status: 200,
    headers: {
      'Content-Type': tipo,
      'Cache-Control': versionada ? 'public, max-age=604800, s-maxage=31536000, immutable' : 'public, max-age=3600, s-maxage=86400',
      'Access-Control-Allow-Origin': '*',
    },
  })
  if (cache && request.method === 'GET') esperar(cache.put(chave, resposta.clone()))
  return resposta
}

/*
 * /dados/indices/{id}: o índice aberto, do cache da borda ou (1 leitura) do Firestore.
 * Só a lista aberta das regras (indicePublico); erro do Firestore nunca é guardado — o app então lê
 * direto do banco (services/borda.js), como antes.
 */
export async function dadosPublicos(request, { buscar = fetch, cache = globalThis.caches?.default, esperar = () => {} } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return vazio(405)
  const url = new URL(request.url)
  const id = indiceDoCaminho(url.pathname)
  if (!id) return vazio(404)

  // a chave ignora o que vier depois do "?": ninguém fura o cache com ?x=1, ?x=2…
  const chave = new Request(`${url.origin}${url.pathname}`, { method: 'GET' })
  const guardada = await cache?.match(chave)
  if (guardada) return navegador(guardada)

  let r
  try {
    r = await buscar(enderecoFirestore('indices', id), { headers: { accept: 'application/json' } })
  } catch {
    return vazio(502)
  }
  if (r.status !== 200 && r.status !== 404) return vazio(502)
  const dados = r.status === 404 ? null : camposDoFirestore((await r.json())?.fields)
  const validade = dados ? VALIDADE_INDICE : VALIDADE_AUSENTE
  const resposta = new Response(JSON.stringify(respostaDaBorda(dados)), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${validade}`, // o que a borda guarda
      'X-Lido-Em': new Date().toISOString(),
    },
  })
  if (cache && request.method === 'GET') esperar(cache.put(chave, resposta.clone()))
  return navegador(resposta)
}

/*
 * /dados/doc/{colecao}/{id}, /dados/estudio/{slug} e /dados/partes/dubladores/{id}: a resposta da REST do Firestore como veio (o app
 * converte), guardada 1 hora. Sem converter aqui: o índice de um dublador grande passa de 1 MB na REST e
 * o Worker grátis tem 10 ms de CPU — repassar o corpo não gasta CPU.
 *   200: o documento (ou a lista das partes) — cabeçalho X-Borda: 1
 *   não existe: corpo "{}" e X-Existe: 0 (guardado 10 min: o que a importação criar aparece logo)
 *   erro do Firestore: 502 sem guardar (o app lê direto do banco)
 */
export async function documentosPublicos(request, { buscar = fetch, cache = globalThis.caches?.default, esperar = () => {} } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return vazio(405)
  const url = new URL(request.url)
  const doc = documentoDoCaminho(url.pathname)
  const estudio = doc ? null : estudioDoCaminho(url.pathname)
  const dublador = doc || estudio ? null : dubladorDasPartes(url.pathname)
  if (!doc && !estudio && !dublador) return vazio(404)
  // as listas vêm em páginas (a REST corta por tamanho): ?pagina=<nextPageToken> é a próxima, guardada à parte
  const pagina = url.searchParams.get('pagina')
  if (pagina !== null && (doc || !TOKEN_DE_PAGINA.test(pagina))) return vazio(400)

  const chave = new Request(`${url.origin}${url.pathname}${pagina ? `?pagina=${encodeURIComponent(pagina)}` : ''}`, { method: 'GET' })
  const guardada = await cache?.match(chave)
  if (guardada) return navegador(guardada)

  let r
  try {
    const endereco = doc ? enderecoFirestore(doc.colecao, doc.id) : estudio ? enderecoDasPartes(estudio) : enderecoDasPartesDoDublador(dublador)
    r = await buscar(pagina ? `${endereco}&pageToken=${encodeURIComponent(pagina)}` : endereco, { headers: { accept: 'application/json' } })
  } catch {
    return vazio(502)
  }
  if (r.status !== 200 && r.status !== 404) return vazio(502)
  const existe = r.status === 200
  const resposta = new Response(existe ? r.body : '{}', {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${existe ? VALIDADE_DOCUMENTO : VALIDADE_AUSENTE}`, // o que a borda guarda
      'X-Borda': '1',
      'X-Existe': existe ? '1' : '0',
      'X-Lido-Em': new Date().toISOString(),
    },
  })
  if (cache && request.method === 'GET') esperar(cache.put(chave, resposta.clone()))
  return navegador(resposta)
}

/*
 * /dados/dublanet/{tid}: a página do tópico do DubLanet (a versão simplificada, "archive"), guardada 30 dias.
 * O fórum cai e fica lento com frequência (12/2026: 2 s, 3 s, 8 s, 11 s, depois mais de 15 s); uma ficha
 * de dublagem quase nunca muda. Quem lê é a função fichaDublanet (functions/dublanet.js), que lê a ficha
 * do HTML e, se não achar ficha (página de erro guardada), pede ?esquecer=1 para apagar a cópia.
 *   200: o HTML (X-Borda: 1; X-Da-Copia: 1 se veio da cópia)
 *   o DubLanet não respondeu (25 s) ou deu erro: 504/502 com X-Borda: 1 (nada é guardado)
 *   ?soCopia=1: só a cópia guardada, sem pedir ao fórum (com o DubLanet fora, o app ainda completa o que o
 *     vigia guardou: functions/vigiaDublanet.js); sem cópia, 404 com X-Borda: 1 e X-Sem-Copia: 1
 * Só o id numérico do tópico: o Worker não vira ponte para outro endereço.
 *
 * A GUARDA ÚNICA (dez/2026): a cópia do cache é de cada data center da Cloudflare — o GitHub Actions caía num
 * sem a cópia e esbarrava no fórum lento. A ficha lida do fórum vai também para o Workers KV (env.FICHAS_DUBLANET,
 * gzip, 90 dias), que vale para todos: cache do data center → KV → fórum. O KV é opcional (sem ele, como antes) e
 * nunca derruba a resposta: no plano grátis, passar do limite do dia (1.000 gravações) faz a operação FALHAR (não
 * cobra) — a ficha só deixa de ir para a guarda. X-Da-Guarda: 1 quando veio do KV.
 */
export const VALIDADE_DUBLANET = 30 * 24 * 3600
export const VALIDADE_GUARDA = 90 * 24 * 3600
const chaveDaGuarda = (tid) => `t${tid}`
// os bytes como o fórum mandou (UTF-8, dez/2026): nada de decodificar e codificar de novo
const compactar = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
const descompactar = (gz) => new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
const ESPERA_DUBLANET = 25_000
const urlDoArquivo = (tid) => `https://www.dublanet.com.br/comunidade/archive/index.php?thread-${tid}.html` // = src/utils/fichaDublanet.js

export async function fichasDoDublanet(request, { buscar = fetch, cache = globalThis.caches?.default, guarda = null, esperar = () => {}, espera = ESPERA_DUBLANET } = {}) {
  if (request.method !== 'GET') return vazio(405)
  const url = new URL(request.url)
  const m = /^\/dados\/dublanet\/(\d{1,9})$/.exec(url.pathname)
  if (!m) return vazio(404)
  const tid = Number(m[1])
  const chave = new Request(`${url.origin}/dados/dublanet/${tid}`, { method: 'GET' })
  const comCarimbo = (status, extra = {}) => new Response(null, { status, headers: { 'X-Borda': '1', 'Cache-Control': 'no-store', ...extra } })

  const daPagina = (html, extra = {}, tipo = 'text/html; charset=UTF-8') => new Response(html, {
    status: 200,
    headers: { 'Content-Type': tipo, 'Cache-Control': `public, max-age=${VALIDADE_DUBLANET}`, 'X-Borda': '1', ...extra },
  })

  if (url.searchParams.get('esquecer') === '1') {
    await cache?.delete(chave)
    await guarda?.delete(chaveDaGuarda(tid)).catch(() => null)
    return comCarimbo(204)
  }
  const guardada = await cache?.match(chave)
  if (guardada) {
    const saida = new Response(guardada.body, guardada)
    saida.headers.set('X-Da-Copia', '1')
    return saida
  }
  // a guarda única: outro data center já leu este tópico do fórum
  const naGuarda = await guarda?.get(chaveDaGuarda(tid), { type: 'arrayBuffer' }).catch(() => null)
  if (naGuarda) {
    const html = await descompactar(naGuarda).catch(() => null)
    if (html) {
      if (cache) esperar(cache.put(chave, daPagina(html)))
      return daPagina(html, { 'X-Da-Copia': '1', 'X-Da-Guarda': '1' })
    }
  }
  if (url.searchParams.get('soCopia') === '1') return comCarimbo(404, { 'X-Sem-Copia': '1' })

  let r
  try {
    r = await buscar(urlDoArquivo(tid), {
      headers: { 'User-Agent': 'MustWatch/1.0 (+https://mustwatch.com.br)', Accept: 'text/html' },
      signal: AbortSignal.timeout(espera),
    })
  } catch {
    return comCarimbo(504)
  }
  if (!r.ok) return comCarimbo(502, { 'X-Status-Dublanet': String(r.status) })
  let html
  try {
    html = await r.arrayBuffer()
  } catch {
    return comCarimbo(504) // o fórum começou a mandar e parou
  }
  const resposta = daPagina(html, { 'X-Lido-Em': new Date().toISOString() }, r.headers.get('content-type') || undefined)
  if (cache) esperar(cache.put(chave, resposta.clone()))
  if (guarda) esperar(compactar(html).then((gz) => guarda.put(chaveDaGuarda(tid), gz, { expirationTtl: VALIDADE_GUARDA })).catch(() => null))
  return resposta
}

// o navegador guarda pouco (o app já tem a cópia do dia); a borda guarda a hora inteira
function navegador(resposta) {
  const saida = new Response(resposta.body, resposta)
  saida.headers.set('Cache-Control', `public, max-age=${VALIDADE_NAVEGADOR}`)
  return saida
}

/*
 * A API privada da dublagem (design em docs/superpowers/specs/2026-12-21-api-dublagem-design.md):
 *   /api/v1/{movie|tv}/{tmdbId}/dubbing   a obra (utils/dublagemParaApi.js)
 *   /api/v1/voice_actor/{id}?page=N       os trabalhos do dublador (utils/dubladorParaApi.js): uma página por
 *                                         parte do índice (o dublador inteiro passaria do limite de CPU)
 *   /api/v1/search/voice_actor?query=     busca pelo nome (utils/buscaDaApi.js), na lista enxuta que a
 *                                         publicação grava (dist/dados/busca-dubladores.json), lida 1 vez por hora
 * Lê pelas MESMAS cópias de /dados/doc/… (documentosPublicos): o que o site já abriu não custa leitura do banco;
 * a parte do índice ganha a própria cópia de 6 h.
 *   chave: Authorization: Bearer <uma das chaves do segredo API_CHAVES, separadas por vírgula>; o segredo é
 *     criado no painel do Cloudflare (nunca no código). Sem segredo: 503 (desligada). Sem/errada: 401.
 *   404: caminho fora do formato ou obra sem voz · 502: o Firestore não respondeu · OPTIONS: 204 (CORS)
 */
const ROTA_DA_API = /^\/api\/v1\/(movie|tv)\/(\d{1,10})\/dubbing$/
const ROTA_DO_DUBLADOR = /^\/api\/v1\/voice_actor\/(\d{1,10}|mw-[a-z0-9-]{1,100})$/
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization',
  'Access-Control-Max-Age': '86400',
}
const respostaDaApi = (status, corpo, extras = {}) => new Response(corpo === null ? null : JSON.stringify(corpo), {
  status,
  headers: { ...(corpo === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }), 'Cache-Control': 'no-store', ...CORS, ...extras },
})

// comparação em tempo constante (não revela, pelo tempo, quantas letras acertou)
function mesmaChave(a, b) {
  const x = String(a)
  const y = String(b)
  let diferenca = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diferenca |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0)
  return diferenca === 0
}
export function chaveValida(cabecalho, segredo) {
  const recebida = /^Bearer\s+(\S+)$/i.exec(String(cabecalho || '').trim())?.[1]
  if (!recebida) return false
  let ok = false
  for (const chave of String(segredo || '').split(',').map((c) => c.trim()).filter(Boolean)) ok = mesmaChave(recebida, chave) || ok
  return ok
}

// a lista da busca lida nesta instância do Worker (vale 1 hora; cada instância lê o arquivo uma vez)
const LISTA_DA_BUSCA = {}
const VALIDADE_DA_LISTA = 3600 * 1000

async function apiDaBusca(url, { buscar, memoria }) {
  const consulta = url.searchParams.get('query')
  if (!consultaValida(consulta)) return respostaDaApi(400, { error: 'invalid_query', detail: 'query: 2 a 60 letras' })
  if (!memoria.lista || Date.now() - memoria.em > VALIDADE_DA_LISTA) {
    try {
      const r = await buscar(`${url.origin}/dados/busca-dubladores.json`, { headers: { accept: 'application/json' } })
      const corpo = r.ok ? await r.json() : null
      if (!Array.isArray(corpo?.pessoas)) return respostaDaApi(503, { error: 'search_unavailable' })
      Object.assign(memoria, { lista: corpo.pessoas, em: Date.now() })
    } catch {
      return respostaDaApi(503, { error: 'search_unavailable' })
    }
  }
  return respostaDaApi(200, resultadoDaBusca(memoria.lista, consulta), { 'Cache-Control': 'private, max-age=3600' })
}

export async function apiDublagem(request, { buscar = fetch, cache = globalThis.caches?.default, esperar = () => {}, env = {}, memoria = LISTA_DA_BUSCA } = {}) {
  if (request.method === 'OPTIONS') return respostaDaApi(204, null)
  if (request.method !== 'GET' && request.method !== 'HEAD') return respostaDaApi(405, { error: 'method_not_allowed' })
  if (!String(env?.API_CHAVES || '').trim()) return respostaDaApi(503, { error: 'api_disabled' })
  if (!chaveValida(request.headers.get('authorization'), env.API_CHAVES)) return respostaDaApi(401, { error: 'unauthorized' })
  const url = new URL(request.url)
  const opcoes = { buscar, cache, esperar }
  if (url.pathname === '/api/v1/search/voice_actor') return apiDaBusca(url, { buscar, memoria })
  const dublador = ROTA_DO_DUBLADOR.exec(url.pathname)
  if (dublador) return apiDoDublador(url, dublador[1], opcoes)
  const m = ROTA_DA_API.exec(url.pathname)
  if (!m) return respostaDaApi(404, { error: 'not_found' })
  const tipo = m[1] === 'tv' ? 'serie' : 'filme'
  const id = Number(m[2])

  const doc = await documentoDaBorda(url.origin, 'dublagens', `${tipo}:${id}`, opcoes)
  if (doc === 'erro') return respostaDaApi(502, { error: 'upstream_unavailable' })
  const dados = doc ? dublagemParaApi(doc, { tipo, id }) : null
  if (!dados) return respostaDaApi(404, { error: 'not_found' })
  return respostaDaApi(200, dados, { 'Cache-Control': 'private, max-age=3600' })
}

// o documento pela cópia de /dados/doc/… (a mesma do site) → os campos, null (não existe) ou 'erro'
async function documentoDaBorda(origem, colecao, id, opcoes) {
  const r = await documentosPublicos(new Request(`${origem}/dados/doc/${colecao}/${encodeURIComponent(id)}`), opcoes)
  if (r.status !== 200) return 'erro'
  if (r.headers.get('X-Existe') === '0') return null
  try {
    return camposDoFirestore((await r.json())?.fields)
  } catch {
    return 'erro'
  }
}

// uma parte do índice do dublador (dubladores/{id}/partes/{n}), com cópia de 6 h na borda → campos, null ou 'erro'
async function parteDoDublador(origem, id, n, { buscar, cache, esperar }) {
  const chave = new Request(`${origem}/dados/parte/dubladores/${encodeURIComponent(id)}/${n}`, { method: 'GET' })
  let r = await cache?.match(chave)
  if (!r) {
    try {
      r = await buscar(enderecoFirestore(`dubladores/${encodeURIComponent(id)}/partes`, String(n)), { headers: { accept: 'application/json' } })
    } catch {
      return 'erro'
    }
    if (r.status === 404) return null
    if (r.status !== 200) return 'erro'
    const corpo = await r.text()
    if (cache) esperar(cache.put(chave, new Response(corpo, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${VALIDADE_DOCUMENTO}` } })))
    r = new Response(corpo)
  }
  try {
    return camposDoFirestore((await r.json())?.fields)
  } catch {
    return 'erro'
  }
}

async function apiDoDublador(url, id, opcoes) {
  const textoDaPagina = url.searchParams.get('page') ?? '1'
  const pagina = /^\d{1,3}$/.test(textoDaPagina) ? Number(textoDaPagina) : 0
  const doc = await documentoDaBorda(url.origin, 'dubladores', id, opcoes)
  if (doc === 'erro') return respostaDaApi(502, { error: 'upstream_unavailable' })
  if (!doc) return respostaDaApi(404, { error: 'not_found' })
  const totalPaginas = Number(doc.partes) > 0 ? Number(doc.partes) : 1
  if (pagina < 1 || pagina > totalPaginas) return respostaDaApi(404, { error: 'page_not_found' })
  let obras = doc.obras
  if (Number(doc.partes) > 0) {
    const parte = await parteDoDublador(url.origin, id, pagina - 1, opcoes)
    if (parte === 'erro') return respostaDaApi(502, { error: 'upstream_unavailable' })
    obras = parte?.obras || {}
  }
  return respostaDaApi(200, dubladorParaApi(doc, { id, pagina, totalPaginas, obras }), { 'Cache-Control': 'private, max-age=3600' })
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (pathname === '/erros') return tunelDoSentry(request)
    if (pathname.startsWith('/img/')) return ponteDeImagens(request, { esperar: (p) => ctx.waitUntil(p) })
    // só /dados/indices/… é da borda; o resto de /dados/ são arquivos do site (dist/dados/titulos-populares.json,
    // gerado no deploy) e segue para o Hosting — antes a borda respondia 404 e a Busca/popularidade ficavam sem eles
    if (pathname.startsWith('/dados/indices/')) return dadosPublicos(request, { esperar: (p) => ctx.waitUntil(p) })
    if (pathname.startsWith('/dados/dublanet/')) return fichasDoDublanet(request, { guarda: env?.FICHAS_DUBLANET || null, esperar: (p) => ctx.waitUntil(p) })
    if (pathname.startsWith('/dados/doc/') || pathname.startsWith('/dados/estudio/') || pathname.startsWith('/dados/partes/')) {
      return documentosPublicos(request, { esperar: (p) => ctx.waitUntil(p) })
    }
    if (pathname.startsWith('/api/')) return apiDublagem(request, { env, esperar: (p) => ctx.waitUntil(p) })
    // rota que não é desta borda (não deveria chegar: wrangler.toml só manda estas): segue para o Firebase
    return fetch(request)
  },
}
