/*
 Acesso à Dublagem Wiki: JSONP direto do navegador com reserva na Cloud Function,
 busca de páginas, wikitexto, categorias e imagens.

 Dublagem Wiki (Fandom / MediaWiki), conteúdo sob CC BY-SA: sempre exibir o crédito com link
 para a página de origem (o app grava `fonte` junto com a dublagem). A API do Fandom não libera
 CORS, então as consultas vão por JSONP e, se falharem, pela Cloud Function `dublagemWiki` (só
 admin); a leitura do wikitexto fica no app. Cada tela importa direto do módulo do assunto (sem
 um arquivo que reúna todos — ele puxava o leitor inteiro para páginas que não o usam):
   api          busca, wikitexto, categorias, imagens (JSONP + Cloud Function)
   marcacao     limpar marcação, campos, seções, tabelas, nomes
   infobox      título/ano, ficha da dublagem, temporadas, estúdios
   interpretar  página da obra → linhas de dublagem
   dublanet     páginas antigas em texto corrido
   perfis       perfil de dublador e de estúdio
   textoSimples ficha colada como texto
 WIKI_BASE e WIKI_NOME ficam em utils/fontes.js.
*/
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { WIKI_BASE, WIKI_NOME, ehPaginaDeLista } from '@/utils/fontes'
import { CATEGORIAS_DAS_DECADAS, ehCategoriaDeJogo } from '@/utils/importacaoLote'
import { tituloDaPagina } from '@/utils/correspondenciaWiki'
import { lerInfoboxObra } from './infobox.js'
import { consultaDoLote, imagensDaResposta, nomesDosArquivos, urlsBoas } from '@/utils/imagensWiki'

export const urlDaPagina = (titulo) =>
  `${WIKI_BASE}/wiki/${encodeURIComponent(String(titulo).replace(/ /g, '_'))}`

const chamarFuncao = (dados) => chamarFuncaoFirebase('dublagemWiki', dados)

/*
 * JSONP: a API do MediaWiki aceita "callback=", e o navegador carrega a resposta
 * como <script>, sem passar pelo bloqueio de CORS. Como roda no navegador de quem
 * está usando, não esbarra no bloqueio que o Fandom aplica aos servidores do Google.
 */
let contadorJsonp = 0
function chamarApiJsonp(params, tempoLimite = 12000) {
  return new Promise((resolve, reject) => {
    const nome = `__mustwatchWiki${Date.now()}_${contadorJsonp++}`
    const url = new URL(`${WIKI_BASE}/api.php`)
    Object.entries({ format: 'json', callback: nome, ...params }).forEach(([k, v]) => url.searchParams.set(k, v))

    const script = document.createElement('script')
    const limpar = () => {
      clearTimeout(timer)
      delete window[nome]
      script.remove()
    }
    const timer = setTimeout(() => { limpar(); reject(new Error('Tempo esgotado ao consultar a wiki')) }, tempoLimite)
    window[nome] = (dados) => {
      limpar()
      if (dados?.error) reject(new Error(dados.error.info || 'Erro na API da wiki'))
      else resolve(dados)
    }
    script.onerror = () => { limpar(); reject(new Error('A wiki não respondeu')) }
    script.src = url.toString()
    document.head.appendChild(script)
  })
}

// Tenta direto do navegador (JSONP); se falhar, usa a Cloud Function
async function comReserva(direto, reserva) {
  try {
    return await direto()
  } catch (erroDireto) {
    console.warn('[Must Watch] Wiki direto do navegador falhou, tentando pelo servidor:', erroDireto?.message)
    return reserva()
  }
}

/*
 * Quais destes títulos existem na wiki (uma consulta só, até 50), já com o redirecionamento
 * resolvido, na ordem pedida. Para conferir de uma vez "Aladdin (2019)", "Aladdin (filme)"…
 * Sem a reserva no servidor: se a wiki não responder, devolve [] e a busca normal segue.
 */
export async function paginasQueExistem(titulos = []) {
  const lista = [...new Set(titulos.filter(Boolean))].slice(0, 50)
  if (!lista.length) return []
  try {
    const dados = await chamarApiJsonp({ action: 'query', titles: lista.join('|'), redirects: '1' })
    const q = dados?.query || {}
    const destino = new Map()
    for (const n of q.normalized || []) destino.set(n.from, n.to)
    for (const r of q.redirects || []) destino.set(r.from, r.to)
    const final = (t) => { let x = t; for (let i = 0; i < 3 && destino.has(x); i++) x = destino.get(x); return x }
    const existem = new Set(Object.values(q.pages || {}).filter((p) => p && !('missing' in p) && !('invalid' in p)).map((p) => p.title))
    return [...new Set(lista.map(final).filter((t) => existem.has(t)))]
  } catch {
    return []
  }
}

/* Páginas da wiki que batem com o texto (título da obra, em geral) */
export async function buscarPaginasWiki(texto) {
  const termo = String(texto || '').trim()
  if (termo.length < 2) return []
  const titulos = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'query', list: 'search', srsearch: termo, srlimit: '8', srnamespace: '0' })
      return (dados?.query?.search || []).map((r) => String(r.title))
    },
    async () => (await chamarFuncao({ acao: 'buscar', termo })).paginas || [],
  )
  return titulos.map((titulo) => ({ titulo, url: urlDaPagina(titulo) }))
}

/* Wikitexto de uma página (segue redirecionamentos) */
/*
 * Wikitexto de uma página, com a identidade dela na wiki:
 *   pageid — número fixo da página (não muda se ela for renomeada)
 *   revid  — número da edição lida (muda a cada edição na wiki)
 */
export async function obterWikitexto(titulo) {
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'parse', page: titulo, prop: 'wikitext', redirects: '1' })
      return {
        titulo: dados?.parse?.title || titulo,
        wikitexto: dados?.parse?.wikitext?.['*'] ?? '',
        pageid: dados?.parse?.pageid,
        revid: dados?.parse?.revid,
      }
    },
    () => chamarFuncao({ acao: 'pagina', titulo }),
  )
  const tituloFinal = resultado.titulo || titulo
  return {
    titulo: tituloFinal,
    url: urlDaPagina(tituloFinal),
    wikitexto: String(resultado.wikitexto || ''),
    pageid: numeroWiki(resultado.pageid),
    revid: numeroWiki(resultado.revid),
  }
}

const numeroWiki = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

/* Fonte gravada junto da dublagem (crédito + identidade da página + o ano dela, para a Auditoria) */
export const fonteDaPagina = (pagina) => ({
  nome: WIKI_NOME,
  url: pagina.url,
  titulo: pagina.titulo,
  pageid: pagina.pageid ?? null,
  revid: pagina.revid ?? null,
  anoPagina: anoDaPaginaWiki(pagina),
})

/* o ano da página: o do infobox ou o do nome ("Aladdin (2019)") */
export function anoDaPaginaWiki({ titulo, wikitexto } = {}) {
  const doInfobox = wikitexto ? lerInfoboxObra(wikitexto).ano : null
  return doInfobox || tituloDaPagina(titulo).ano || null
}

/*
 * O wikitexto de várias páginas numa consulta só (até 50): para a Auditoria conferir o ano das
 * páginas ligadas às obras. → Map(título → { wikitexto, revid }). Sem reserva no servidor.
 */
export async function wikitextosEmLote(titulos = []) {
  const lista = [...new Set(titulos.filter(Boolean))].slice(0, 50)
  const mapa = new Map()
  if (!lista.length) return mapa
  const dados = await chamarApiJsonp({ action: 'query', prop: 'revisions', rvprop: 'content|ids', rvslots: 'main', titles: lista.join('|'), redirects: '1' }, 20000)
  const q = dados?.query || {}
  const origem = new Map()
  for (const r of [...(q.normalized || []), ...(q.redirects || [])]) origem.set(r.to, origem.get(r.from) || r.from)
  for (const p of Object.values(q.pages || {})) {
    const rev = p?.revisions?.[0]
    if (!rev) continue
    const wikitexto = rev.slots?.main?.['*'] ?? rev.slots?.main?.content ?? rev['*'] ?? ''
    const info = { wikitexto: String(wikitexto), revid: numeroWiki(rev.revid) }
    mapa.set(p.title, info)
    if (origem.has(p.title)) mapa.set(origem.get(p.title), info)
  }
  return mapa
}

/*
 * A última edição de várias páginas numa consulta só (até 50), sem o texto: para a Auditoria ver
 * quais mudaram desde a importação. → Map(título pedido → { revid, em (ms), usuario, comentario }).
 * Página que não existe mais fica de fora do Map. Sem reserva no servidor (erro = a wiki não respondeu).
 */
export async function ultimasEdicoes(titulos = []) {
  const lista = [...new Set(titulos.filter(Boolean))].slice(0, 50)
  const mapa = new Map()
  if (!lista.length) return mapa
  const dados = await chamarApiJsonp({ action: 'query', prop: 'revisions', rvprop: 'ids|timestamp|user|comment', titles: lista.join('|'), redirects: '1' }, 20000)
  const q = dados?.query || {}
  const origens = new Map() // título final → títulos pedidos (normalizado e redirecionado)
  for (const r of [...(q.normalized || []), ...(q.redirects || [])]) {
    origens.set(r.to, [...(origens.get(r.to) || []), ...(origens.get(r.from) || []), r.from])
  }
  for (const p of Object.values(q.pages || {})) {
    const rev = p?.revisions?.[0]
    if (!rev) continue
    const info = { revid: numeroWiki(rev.revid), em: Date.parse(rev.timestamp) || null, usuario: rev.user || '', comentario: String(rev.comment || '').slice(0, 200) }
    for (const t of [p.title, ...(origens.get(p.title) || [])]) mapa.set(t, info)
  }
  return mapa
}

/*
 * Páginas de uma categoria da wiki (ex.: "Filmes", "Séries"), 50 por vez.
 * Devolve { titulos, continuar } — passe "continuar" para pegar o próximo bloco;
 * quando vier null, a categoria acabou.
 */
/*
 * aPartirDe: começa a listagem neste título (ordem alfabética da categoria), quando
 * não há cursor salvo — para retomar de onde parou depois de limpar o navegador.
 */
export async function listarPaginasDaCategoria(categoria, continuar = null, { aPartirDe = '' } = {}) {
  // as páginas de lista ("Anexo:…") saem; um bloco que era só delas não pode voltar vazio (o lote acharia que a
  // categoria acabou): busca o seguinte, até 5 blocos
  for (let volta = 0; volta < 5; volta++) {
    const bloco = await blocoDaCategoria(categoria, continuar, { aPartirDe: volta ? '' : aPartirDe })
    const titulos = bloco.titulos.filter((t) => !ehPaginaDeLista(t))
    if (titulos.length || !bloco.continuar) {
      const pageids = Object.fromEntries(Object.entries(bloco.pageids).filter(([t]) => !ehPaginaDeLista(t)))
      return { titulos, pageids, continuar: bloco.continuar }
    }
    continuar = bloco.continuar
  }
  return { titulos: [], pageids: {}, continuar }
}

async function blocoDaCategoria(categoria, continuar = null, { aPartirDe = '' } = {}) {
  const params = {
    action: 'query',
    list: 'categorymembers',
    cmtitle: `Categoria:${String(categoria).replace(/^Categoria:/i, '')}`,
    cmlimit: '50',
    cmnamespace: '0',
    cmtype: 'page',
  }
  if (continuar) params.cmcontinue = continuar
  else if (aPartirDe) params.cmstartsortkeyprefix = aPartirDe
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp(params)
      // erro da wiki (o cursor do "continuar" venceu, por exemplo) NÃO é "a categoria acabou": sem
      // isto, a lista vinha vazia e a importação marcava "Categoria concluída" no meio (nov/2026, Filmes em "N")
      if (dados?.error || !dados?.query) throw new Error(`a wiki recusou a lista (${dados?.error?.code || 'sem resposta'})`)
      const membros = dados.query.categorymembers || []
      return {
        titulos: membros.map((p) => String(p.title)),
        pageids: membros.map((p) => p.pageid),
        continuar: dados?.continue?.cmcontinue || null,
      }
    },
    () => chamarFuncao({ acao: 'categoria', categoria, continuar, aPartirDe: continuar ? '' : aPartirDe }),
  )
  const titulos = resultado.titulos || []
  // título -> pageid (a Cloud Function antiga não mandava pageids: fica vazio)
  const pageids = {}
  titulos.forEach((t, i) => { const id = numeroWiki(resultado.pageids?.[i]); if (id) pageids[t] = id })
  return { titulos, pageids, continuar: resultado.continuar || null }
}

/*
 * "Todas as dublagens" (utils/importacaoLote.js): as páginas das "Dublagens dos anos …", uma década depois
 * da outra, 50 por vez, SEM os jogos (a mesma consulta traz se a página está numa categoria de jogo).
 * continuar: '<índice da década>|<cursor da wiki>' (texto, como o das outras categorias).
 * Página repetida entre décadas (redublagem) é pulada pelo banco, como nas outras.
 */
const CATEGORIAS_DE_JOGO = ['Categoria:Jogos Eletrônicos', 'Categoria:Jogos para PC']
export async function listarTodasAsDublagens(continuar = null) {
  const [indiceTexto, ...resto] = String(continuar || '0|').split('|')
  let indice = Math.max(0, Number(indiceTexto) || 0)
  let cursor = resto.join('|') || null
  while (indice < CATEGORIAS_DAS_DECADAS.length) {
    const params = {
      action: 'query',
      generator: 'categorymembers',
      gcmtitle: `Categoria:${CATEGORIAS_DAS_DECADAS[indice]}`,
      gcmlimit: '50',
      gcmnamespace: '0',
      gcmtype: 'page',
      prop: 'categories',
      clcategories: CATEGORIAS_DE_JOGO.join('|'),
      cllimit: 'max',
    }
    if (cursor) params.gcmcontinue = cursor
    const dados = await chamarApiJsonp(params)
    if (dados?.error) throw new Error(`a wiki recusou a lista (${dados.error.code || 'sem resposta'})`)
    const paginas = Object.values(dados?.query?.pages || {})
      .filter((p) => !(p.categories || []).some((c) => ehCategoriaDeJogo(c.title)) && !ehPaginaDeLista(p.title))
      .sort((a, b) => String(a.title).localeCompare(String(b.title)))
    const proximo = dados?.continue?.gcmcontinue || null
    const continuarDepois = proximo ? `${indice}|${proximo}` : (indice + 1 < CATEGORIAS_DAS_DECADAS.length ? `${indice + 1}|` : null)
    if (paginas.length || !continuarDepois) {
      const pageids = {}
      for (const p of paginas) { const id = numeroWiki(p.pageid); if (id) pageids[p.title] = id }
      return { titulos: paginas.map((p) => String(p.title)), pageids, continuar: continuarDepois }
    }
    // o bloco só tinha jogos (ou listas "Anexo:"): segue sem voltar ao motor (que pararia num bloco vazio)
    ;[indice, cursor] = proximo ? [indice, proximo] : [indice + 1, null]
  }
  return { titulos: [], pageids: {}, continuar: null }
}

/*
 * Quantas páginas cada categoria da wiki tem (1 consulta para todas).
 * { 'Filmes': 12345, 'Séries': 6789, ... } — null se a wiki não responder.
 */
export async function contarPaginasDasCategorias(categorias = []) {
  if (!categorias.length) return null
  try {
    const dados = await chamarApiJsonp({
      action: 'query',
      prop: 'categoryinfo',
      titles: categorias.map((c) => `Categoria:${c}`).join('|'),
    })
    const saida = {}
    for (const pagina of Object.values(dados?.query?.pages || {})) {
      const nome = String(pagina.title || '').replace(/^Categoria:/i, '')
      saida[nome] = Number(pagina.categoryinfo?.pages || 0)
    }
    return saida
  } catch {
    return null
  }
}

/*
 * O áudio de uma amostra de voz da wiki ("Xuxinha (2ª voz).ogg") → Blob. Vem pelo servidor
 * (dublagemWiki, ação "audio", só admin): o servidor de arquivos da Fandom não libera o navegador
 * de outro site (CORS) e recusa quem não vem da própria wiki.
 */
export async function baixarAudioWiki(arquivo) {
  const { base64, tipo } = await chamarFuncao({ acao: 'audio', arquivo: String(arquivo || '') })
  const binario = atob(String(base64 || ''))
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return new Blob([bytes], { type: tipo || 'application/octet-stream' })
}

/*
 * Vários arquivos de uma vez (as fotos dos personagens da tabela de elenco): 1 consulta a cada 50.
 * → Map(arquivo → url). Sem o navegador alcançar a wiki, volta vazio (a importação segue sem as fotos).
 */
export async function urlsDasImagensWiki(arquivos = []) {
  const nomes = nomesDosArquivos(arquivos)
  const urls = new Map()
  for (let i = 0; i < nomes.length; i += 50) {
    const lote = nomes.slice(i, i + 50)
    try {
      // sem as pequenas demais (utils/imagensWiki.js): o card mostra o pôster no lugar
      for (const [nome, url] of urlsBoas(imagensDaResposta(await chamarApiJsonp(consultaDoLote(lote)), lote))) urls.set(nome, url)
    } catch (erro) {
      console.warn('[Must Watch] Fotos dos personagens ficam para a próxima importação:', erro?.message || erro)
      break
    }
  }
  return urls
}

/*
 * Endereço direto de um arquivo de imagem da wiki ("Foto.jpg" -> https://static.wikia…).
 */
export async function urlDaImagemWiki(arquivo) {
  const nome = String(arquivo || '').replace(/^(Arquivo|File|Imagem|Image):/i, '').trim()
  if (!nome) return null
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'query', titles: `File:${nome}`, prop: 'imageinfo', iiprop: 'url' })
      const pagina = Object.values(dados?.query?.pages || {})[0]
      return { url: pagina?.imageinfo?.[0]?.url || null }
    },
    () => chamarFuncao({ acao: 'imagem', arquivo: nome }),
  )
  return resultado.url || null
}

/*
 * As páginas criadas ou editadas na wiki desde `desde` (ms), as mais novas primeiro, uma vez cada
 * (só a última edição): o "Novidades da wiki" do lote (services/novidadesWiki.js). A wiki guarda
 * as mudanças recentes por cerca de 90 dias. → { paginas: [{ titulo, pageid, em }], continuar }
 */
export async function mudancasRecentes({ desde, continuar = null } = {}) {
  const params = {
    action: 'query', list: 'recentchanges', rcnamespace: '0', rctype: 'new|edit', rctoponly: '1',
    rcprop: 'title|ids|timestamp', rclimit: '500', rcend: new Date(desde).toISOString(),
  }
  if (continuar) params.rccontinue = continuar
  const dados = await chamarApiJsonp(params, 20000)
  const paginas = (dados?.query?.recentchanges || []).filter((m) => !ehPaginaDeLista(m.title))
    .map((m) => ({ titulo: String(m.title), pageid: numeroWiki(m.pageid), em: Date.parse(m.timestamp) || null }))
  return { paginas, continuar: dados?.continue?.rccontinue || null }
}

/* As categorias de várias páginas (até 50 numa consulta) → Map(título → ['Filmes', …]) */
export async function categoriasDasPaginas(titulos = []) {
  const lista = [...new Set(titulos.filter(Boolean))].slice(0, 50)
  const mapa = new Map(lista.map((t) => [t, []]))
  if (!lista.length) return mapa
  let continuar = null
  for (let volta = 0; volta < 10; volta++) {
    const params = { action: 'query', prop: 'categories', cllimit: 'max', titles: lista.join('|') }
    if (continuar) Object.assign(params, continuar)
    const dados = await chamarApiJsonp(params, 20000)
    const nomes = new Map((dados?.query?.normalized || []).map((n) => [n.to, n.from]))
    for (const p of Object.values(dados?.query?.pages || {})) {
      const titulo = nomes.get(p.title) || p.title
      const atuais = mapa.get(titulo) || []
      mapa.set(titulo, [...atuais, ...(p.categories || []).map((c) => String(c.title).replace(/^(Categoria|Category):/i, ''))])
    }
    continuar = dados?.continue?.clcontinue ? { clcontinue: dados.continue.clcontinue, continue: dados.continue.continue } : null
    if (!continuar) break
  }
  return mapa
}
