/*
 * O Cloudflare Worker do Must Watch ("a borda"): responde, no próprio Cloudflare, as rotas que antes
 * acordavam uma função do Firebase a cada pedido. O plano grátis do Workers dá 100 mil pedidos por
 * dia sem custo; o Firebase cobra o tempo de cada função ligada (2026-11: R$ 31 num mês).
 *
 *   /erros   o túnel do Sentry (antes: functions/tunelErros.js)
 *   /img/*   a ponte de imagens do canvas (antes: functions/imagemProxy.js), com o cache da borda
 *   /dados/indices/*  os índices abertos, lidos do Firestore e guardados 1 hora aqui — cada visitante
 *                     deixa de gastar uma leitura do banco (src/utils/dadosPublicos.js)
 *   /dados/doc/*      os documentos das páginas abertas (dublagem da obra, índice do dublador e do ator,
 *                     complemento da pessoa) e /dados/estudio/* (o resumo do estúdio): a resposta da REST
 *                     como veio, guardada 1 hora (etapa 2)
 *
 * As regras são as mesmas das funções (functions/sentryEnvelope.js e functions/imagemOrigem.js,
 * importadas daqui): mudou lá, muda aqui. As funções do Firebase continuam publicadas como reserva —
 * se o Worker sair do ar (ou a rota for removida), o pedido volta a cair no Firebase Hosting.
 * Publicação: o CI (wrangler deploy, com CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID). Rotas: wrangler.toml.
 * Testes: tests/borda-cloudflare.test.mjs.
 */
import sentry from '../functions/sentryEnvelope.js'
import imagens from '../functions/imagemOrigem.js'
import {
  VALIDADE_AUSENTE, VALIDADE_DOCUMENTO, VALIDADE_INDICE, VALIDADE_NAVEGADOR,
  camposDoFirestore, documentoDoCaminho, enderecoDasPartes, enderecoFirestore, estudioDoCaminho, indiceDoCaminho, respostaDaBorda,
} from '../src/utils/dadosPublicos.js'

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
 * /dados/doc/{colecao}/{id} e /dados/estudio/{slug}: a resposta da REST do Firestore como veio (o app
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
  if (!doc && !estudio) return vazio(404)

  const chave = new Request(`${url.origin}${url.pathname}`, { method: 'GET' })
  const guardada = await cache?.match(chave)
  if (guardada) return navegador(guardada)

  let r
  try {
    r = await buscar(doc ? enderecoFirestore(doc.colecao, doc.id) : enderecoDasPartes(estudio), { headers: { accept: 'application/json' } })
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

// o navegador guarda pouco (o app já tem a cópia do dia); a borda guarda a hora inteira
function navegador(resposta) {
  const saida = new Response(resposta.body, resposta)
  saida.headers.set('Cache-Control', `public, max-age=${VALIDADE_NAVEGADOR}`)
  return saida
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (pathname === '/erros') return tunelDoSentry(request)
    if (pathname.startsWith('/img/')) return ponteDeImagens(request, { esperar: (p) => ctx.waitUntil(p) })
    // só /dados/indices/… é da borda; o resto de /dados/ são arquivos do site (dist/dados/titulos-populares.json,
    // gerado no deploy) e segue para o Hosting — antes a borda respondia 404 e a Busca/popularidade ficavam sem eles
    if (pathname.startsWith('/dados/indices/')) return dadosPublicos(request, { esperar: (p) => ctx.waitUntil(p) })
    if (pathname.startsWith('/dados/doc/') || pathname.startsWith('/dados/estudio/')) {
      return documentosPublicos(request, { esperar: (p) => ctx.waitUntil(p) })
    }
    // rota que não é desta borda (não deveria chegar: wrangler.toml só manda estas): segue para o Firebase
    return fetch(request)
  },
}
