/*
 * A prévia do link compartilhado (Open Graph).
 *
 * POR QUE ISTO PRECISA SER NO SERVIDOR
 *
 * O app atualiza as meta tags no navegador (src/utils/seo.js). Isso funciona para a aba e
 * para o Google, que executa JavaScript — mas NÃO para o robô do WhatsApp, do Telegram, do
 * Twitter/X, do Discord e do Facebook. Eles baixam o HTML cru e leem as tags que vieram do
 * servidor, sem rodar script nenhum. Como o index.html tem tags fixas, todo link do app
 * mostrava o mesmo cartão com o logo, qualquer que fosse o título.
 *
 * Aqui o Hosting manda as rotas compartilháveis para esta função, que pega o mesmo
 * index.html publicado, troca as tags pelas do título e devolve. Para quem é gente, a página
 * é idêntica — o app sobe normalmente. Para o robô, o cartão vira o banner da obra.
 *
 * CUSTO: a resposta vai com cache de CDN de um dia, então a função roda uma vez por título
 * por dia, não uma vez por visita. Cartão de título não muda de hora em hora.
 *
 * PÁGINA DE UMA VOZ (/ator/{id}): se o admin publicou a imagem da prévia (Divulgação → Cartões →
 * Prévia do link, Storage previas/ator/{id}.jpg, 1200x630), ela entra no lugar da foto do TMDB, que
 * sai em retrato e as redes cortam. O texto vem dos personagens dela no app (dubladores/{id}):
 * "Voz brasileira de Lula Molusco (Bob Esponja), Zoro (One Piece)…". Dublador sem TMDB (mw-…) também.
 * Custo a mais: 1 leitura no Firestore e 1 consulta ao Storage por pessoa por dia (o cache do CDN).
 *
 * GOOGLE (SEO): o robô do Google roda JavaScript, mas indexa primeiro o HTML cru. Por isso
 * a página também sai daqui com o <title> de busca, o canônico (sem ?parâmetros), os dados
 * estruturados (schema.org) e, para título/pessoa que não existe no TMDB, o status 404 com
 * noindex — antes todo endereço respondia 200 e o Google via "soft 404". Os textos são os
 * mesmos do app (src/utils/textosSeo.js).
 *
 * CONTEÚDO NO HTML (Fase 3): além das tags, o servidor escreve o conteúdo da página dentro do
 * <div id="app"> (src/utils/paginaServidor.js): nome, sinopse, elenco, a dublagem com links, os
 * personagens de uma voz, os títulos de um estúdio. O Google lê sem depender do JavaScript do app
 * (o teste ao vivo do Search Console cortava parte dos arquivos e a página saía vazia). O app,
 * ao subir, troca tudo pela página normal. Custo: 1 leitura da dublagem por título por dia.
 *
 * Este arquivo tem a parte pura (ler a rota, montar e injetar as tags) separada da busca,
 * que é o que os testes cobrem.
 */
// textos e dados estruturados do SEO: os mesmos do app (src/utils/textosSeo.js, empacotado)
const seo = require('./gerado/dublagem.cjs')
const { comCompactacao } = require('./compactar')
const { criarLeitor } = require('./bordaServidor')
const { descricaoDaVoz } = seo

const TMDB_API = 'https://api.themoviedb.org/3'
const IMAGEM = 'https://image.tmdb.org/t/p'
const SITE = 'https://mustwatch.com.br' // o mesmo de src/utils/dominio.js
// o HTML base vem direto do Firebase Hosting, sem passar pelo Cloudflare (as regras de robô de lá
// não podem barrar a própria função, que pede de dentro do Google Cloud com user-agent "node")
const ORIGEM = 'https://mustwatch-app.web.app'

/* 1200x630 é o formato que as redes recortam; o w1280 do TMDB cai certinho nele */
const bannerDe = (caminho) => (caminho ? `${IMAGEM}/w1280${caminho}` : '')
const posterDe = (caminho) => (caminho ? `${IMAGEM}/w780${caminho}` : '')

/* texto de prévia: as redes cortam perto de 200 caracteres, então cortamos antes e no espaço */
function resumir(texto, limite = 200) {
  const limpo = String(texto || '').replace(/\s+/g, ' ').trim()
  if (limpo.length <= limite) return limpo
  const corte = limpo.slice(0, limite)
  return `${corte.slice(0, corte.lastIndexOf(' ')) || corte}…`
}

/*
 * Que página é esta? Devolve o que a busca precisa saber, ou null para o caminho seguir
 * como está (a função não inventa prévia para rota que não conhece).
 */
/*
 * Endereços de outro site que usou este domínio antes (/en/nome-do-titulo, /m/054fxq): não são do
 * app. 410 (Gone) diz ao Google que sumiram de vez — saem do relatório de "noindex" em vez de
 * continuarem lá como páginas do app marcadas para não indexar.
 */
const PREFIXOS_DE_OUTRO_SITE = /^\/(en|m)(\/|$)/
function ehDeOutroSite(caminho) {
  return PREFIXOS_DE_OUTRO_SITE.test(String(caminho || '').split('?')[0])
}

/* a página do elenco completo (/titulo/…/elenco): a prévia do título, fora da busca, com o canônico do título */
function ajustesDoElenco(caminho) {
  const m = /^(\/titulo\/(?:filme|serie)\/\d+)\/elenco\/?$/.exec(String(caminho || '').split('?')[0])
  return m ? { canonico: m[1], robots: 'noindex,follow' } : null
}

function rotaDoCaminho(caminho) {
  const limpo = String(caminho || '').split('?')[0].replace(/\/+$/, '')
  let m

  if ((m = /^\/titulo\/(filme|serie)\/(\d+)(?:\/elenco)?$/.exec(limpo))) return { tipo: 'titulo', midia: m[1], id: Number(m[2]) }
  if ((m = /^\/episodio\/(\d+)\/(\d+)\/(\d+)$/.exec(limpo))) {
    return { tipo: 'episodio', id: Number(m[1]), temporada: Number(m[2]), episodio: Number(m[3]) }
  }
  if ((m = /^\/serie\/(\d+)\/temporada\/(\d+)$/.exec(limpo))) return { tipo: 'temporada', id: Number(m[1]), temporada: Number(m[2]) }
  if ((m = /^\/(ator|diretor)\/(\d+)$/.exec(limpo))) return { tipo: 'pessoa', papel: m[1], id: Number(m[2]) }
  // dublador cadastrado só no app (sem TMDB): o id é "mw-nome"
  if ((m = /^\/ator\/(mw-[a-z0-9-]{1,80})$/.exec(limpo))) return { tipo: 'pessoa', papel: 'ator', id: m[1] }
  if ((m = /^\/lista\/([A-Za-z0-9_-]{1,120})$/.exec(limpo))) return { tipo: 'lista', id: m[1] }
  if ((m = /^\/estudio\/([a-z0-9-]{1,80})$/.exec(limpo))) return { tipo: 'estudio', id: m[1] }
  // o personagem numa obra ("quem dubla o Neo"): src/views/PersonagemView.vue
  if ((m = /^\/personagem\/(filme|serie)\/(\d+)\/([a-z0-9-]{1,100})$/.exec(limpo))) return { tipo: 'personagem', midia: m[1], id: Number(m[2]), slug: m[3] }
  // a franquia (coleção do TMDB) e a coleção montada pelo admin (src/utils/colecoes.js)
  if ((m = /^\/franquia\/(\d+)$/.exec(limpo))) return { tipo: 'franquia', id: Number(m[1]) }
  if ((m = /^\/colecao\/([a-z0-9-]{1,80})$/.exec(limpo)) && m[1] !== 'catalogo') return { tipo: 'colecao', id: m[1] }
  // a página especial montada no Admin → Especiais (src/utils/especiais.js)
  if ((m = /^\/especial\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(limpo)) && m[1].length <= 80) return { tipo: 'especial', id: m[1] }
  return null
}

/*
 * As tags, já com o texto pronto. Fica separado da busca porque é o que mais muda de ideia
 * (texto, emoji, formato) e é o que os testes olham.
 */
function montarTags({ titulo, descricao, imagem, url, tipo = 'website', largura = null, altura = null, tituloPagina = '', descricaoPagina = '', esquema = null, robots = '', conteudo = '', preload = '', dadosIniciais = '' }) {
  const t = titulo ? `${titulo} — Must Watch` : 'Must Watch — filmes e séries com a dublagem brasileira'
  const d = resumir(descricao) || 'Descubra o que assistir e quem dá voz aos personagens: dubladores, estúdios e a ficha da dublagem de cada título.'
  const img = imagem || `${SITE}/og-image.jpg`
  // as medidas saem do tamanho pedido ao TMDB (ver injetarTags)
  const banner = img.includes('/w1280')
  const poster = img.includes('/w780')
  return {
    titulo: t,
    descricao: d,
    imagem: img,
    url: url || SITE,
    tipo,
    largura: largura || (banner ? 1280 : poster ? 780 : null),
    altura: altura || (banner ? 720 : poster ? 1170 : null),
    // Google: o <title> e a description de busca (a prévia das redes fica com o título curto),
    // o canônico sem ?parâmetros e os dados estruturados
    tituloPagina: tituloPagina || t,
    descricaoPagina: descricaoPagina || d,
    canonical: url ? seo.canonicalDe(new URL(url, SITE).pathname) : '',
    esquema,
    robots,
    conteudo,
    preload,
    dadosIniciais,
  }
}

const escapar = (s) => String(s || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/*
 * Troca as tags do HTML publicado. Substitui o `content` das que já existem em vez de
 * acrescentar novas: duas tags og:title na mesma página dão resultado imprevisível, e cada
 * rede escolhe uma.
 */
function injetarTags(html, tags) {
  const trocar = (texto, atributo, nome, valor) => {
    const re = new RegExp(`(<meta\\s+${atributo}="${nome}"\\s+content=")[^"]*(")`, 'i')
    return re.test(texto) ? texto.replace(re, `$1${escapar(valor)}$2`) : texto
  }

  let saida = html
  saida = trocar(saida, 'property', 'og:title', tags.titulo)
  saida = trocar(saida, 'property', 'og:description', tags.descricao)
  saida = trocar(saida, 'property', 'og:image', tags.imagem)
  saida = trocar(saida, 'property', 'og:url', tags.url)
  saida = trocar(saida, 'property', 'og:type', tags.tipo)
  saida = trocar(saida, 'name', 'twitter:title', tags.titulo)
  saida = trocar(saida, 'name', 'twitter:description', tags.descricao)
  saida = trocar(saida, 'name', 'twitter:image', tags.imagem)
  saida = trocar(saida, 'name', 'description', tags.descricaoPagina || tags.descricao)
  if (tags.robots) saida = trocar(saida, 'name', 'robots', tags.robots)
  // o alt das tags fixas fala do logo; com o banner da obra ele passa a mentir
  saida = trocar(saida, 'property', 'og:image:alt', tags.titulo)
  /* as medidas declaradas são as do og-image.jpg (1200x630). Trocando a imagem sem trocar
     as medidas, parte das redes recorta errado — então elas acompanham o tamanho pedido
     ao TMDB: w1280 é 1280 de largura e 720 de altura no banner, 1170 no pôster (2:3). */
  if (tags.largura) saida = trocar(saida, 'property', 'og:image:width', String(tags.largura))
  if (tags.altura) saida = trocar(saida, 'property', 'og:image:height', String(tags.altura))
  // o <title> também, para a aba e para quem copia o link em ferramentas que leem só ele
  saida = saida.replace(/<title>[^<]*<\/title>/i, `<title>${escapar(tags.tituloPagina || tags.titulo)}</title>`)
  // canônico e dados estruturados: o app usa os mesmos (data-must-watch-*), então troca em vez de duplicar
  const extras = [
    tags.canonical ? `<link rel="canonical" href="${escapar(tags.canonical)}" data-must-watch-canonical>` : '',
    tags.preload || '', // a imagem grande do topo, para o LCP (utils/paginaServidor.js → preloadDoTopo)
    tags.esquema ? `<script type="application/ld+json" data-must-watch-schema>${jsonSeguro(tags.esquema)}</script>` : '',
  ].filter(Boolean).join('\n')
  if (extras) saida = saida.replace(/<\/head>/i, `${extras}\n</head>`)
  // o conteúdo da página dentro do #app (o Vue troca ao montar); a abertura continua por cima
  // (com-ssr: a abertura do logo não cobre este conteúdo para o visitante — ver o index.html)
  if (tags.conteudo) saida = saida.replace(/<div id="app">/i, `<div id="app" class="com-ssr">${tags.conteudo}`)
  // os dados da página para o app não pedir de novo (utils/dadosIniciais.js): no fim do <body>,
  // para não atrasar a primeira pintura; o script do app (module) só roda depois de ler tudo
  if (tags.dadosIniciais) saida = saida.replace(/<\/body>/i, `${tags.dadosIniciais}\n</body>`)
  return saida
}

/* JSON dentro de <script>: "</script>" num texto do TMDB fecharia a tag antes da hora */
const jsonSeguro = (dados) => JSON.stringify(dados).replace(/</g, '\\u003c')

/* a imagem da prévia publicada pelo admin (Storage): o ?v= muda a cada nova publicação */
const CAMINHO_PREVIA = (id) => `previas/ator/${encodeURIComponent(String(id))}.jpg`
const urlDaPrevia = (bucket, caminho, versao) =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(caminho)}?alt=media${versao ? `&v=${versao}` : ''}`

/* ─────────────── a busca de cada tipo de página ─────────────── */

async function doTmdb(caminho, chave, params = '', lingua = 'pt-BR') {
  const r = await fetch(`${TMDB_API}${caminho}?api_key=${chave}&language=${lingua}${params}`)
  if (!r.ok) throw Object.assign(new Error(`TMDB ${r.status} em ${caminho}`), { status: r.status })
  return r.json()
}

/*
 * A versão em inglês, para o nome do episódio que em português é só "Episódio 4" (o mesmo que o
 * app faz: src/utils/nomeEpisodio.js). Só é pedida quando falta o nome; falhou, a página sai sem.
 */
const doTmdbEmIngles = (caminho, chave) => doTmdb(caminho, chave, '', 'en-US').catch(() => null)

/*
 * As leituras passam pelo leitor (functions/bordaServidor.js): os documentos abertos (dublagens, dubladores,
 * atoresDublados, pessoas, as partes do estúdio) vêm da cópia de 1 hora da borda; o resto, e a borda fora,
 * do Firestore. Sem leitor (os testes), só o Firestore.
 */
const leitorSoDoBanco = (db) => criarLeitor(db, { buscar: async () => null })

/* dizendo se a leitura deu certo (para mandar ao app "não tem dublagem" só quando é verdade) */
const lerDocComCerteza = (leitor, colecao, id) => leitor.doc(colecao, id)

/* um documento (null se não existe, sem banco ou se a leitura falhar: a página sai sem essa parte) */
const lerDoc = (leitor, colecao, id) => leitor.doc(colecao, id).then((r) => r.dados).catch(() => null)

/* [{ id, name }] do TMDB → [{ id, nome }] */
const pessoasDe = (lista = []) => lista.filter((p) => p?.id && p?.name).map((p) => ({ id: p.id, nome: p.name }))

async function dadosDaRota(rota, { chaveTmdb, db, leitor = leitorSoDoBanco(db), previaPropria = async () => null }) {
  if (rota.tipo === 'titulo') {
    const serie = rota.midia === 'serie'
    const chaveObra = `${rota.midia}:${rota.id}`
    /*
     * O MESMO pedido que o app faz (utils/dadosIniciais.js): a resposta vai no HTML e a 1ª
     * abertura do app não vai ao TMDB. Os créditos vêm nela (série: os de todas as temporadas).
     */
    const pedido = seo.pedidoDetalhesTmdb(rota.midia, rota.id)
    const [d, lida] = await Promise.all([
      doTmdb(`/${pedido.caminho}`, chaveTmdb, `&${new URLSearchParams(pedido.params)}`),
      lerDocComCerteza(leitor, 'dublagens', chaveObra),
    ])
    const dublagem = lida.dados
    const elenco = (serie ? d.aggregate_credits?.cast : d.credits?.cast || [])
      ?.filter((p) => p?.id && p?.name)
      .map((p) => ({ id: p.id, nome: p.name, personagem: p.character || seo.papelPrincipal(p.roles) || '' })) || []
    const direcao = pessoasDe(serie ? d.created_by : (d.credits?.crew || []).filter((p) => p.job === 'Director'))
    const generos = (d.genres || []).map((g) => g.name)
    const nome = d.title || d.name || ''
    const data = d.release_date || d.first_air_date || ''
    const ano = String(data).slice(0, 4)
    return {
      titulo: ano ? `${nome} (${ano})` : nome,
      descricao: d.overview,
      imagem: bannerDe(d.backdrop_path) || posterDe(d.poster_path),
      tipo: serie ? 'video.tv_show' : 'video.movie',
      tituloPagina: seo.tituloDaObra({ nome, ano }),
      descricaoPagina: seo.descricaoDaObra({ nome, sinopse: d.overview, vozes: seo.vozesDaDublagem(elenco, dublagem?.atores) }),
      esquema: seo.esquemaObra({
        tipo: rota.midia, id: rota.id, nome, data, sinopse: d.overview, imagem: d.poster_path,
        generos, elenco, direcao, temporadas: d.number_of_seasons,
      }),
      preload: seo.preloadDoTopo(d.backdrop_path),
      conteudo: seo.htmlDaObra({
        tipo: rota.midia, id: rota.id, nome, ano, sinopse: d.overview, generos, elenco, direcao, fundo: d.backdrop_path,
        atores: dublagem?.atores || {}, ficha: dublagem?.ficha || null,
        franquia: d.belongs_to_collection ? { id: d.belongs_to_collection.id, nome: d.belongs_to_collection.name } : null,
      }),
      dadosIniciais: seo.scriptDadosIniciais({
        tmdb: { [seo.chaveTmdb(pedido.caminho, pedido.params)]: seo.enxugarDetalhes(d) },
        // leitura que falhou não vira "sem dublagem": o app lê de novo
        dublagens: lida.ok ? { [chaveObra]: seo.dublagemParaHtml(dublagem) } : {},
      }),
    }
  }

  /*
   * O personagem: a obra do TMDB (o mesmo pedido da página do título, com o elenco) e a dublagem
   * (1 leitura). As mesmas regras da página do app (utils/personagensDaObra.js); slug que não casa
   * nem pelo começo: 404 (o app leva para a obra).
   */
  if (rota.tipo === 'personagem') {
    const serie = rota.midia === 'serie'
    const pedido = seo.pedidoDetalhesTmdb(rota.midia, rota.id)
    const [d, lida] = await Promise.all([
      doTmdb(`/${pedido.caminho}`, chaveTmdb, `&${new URLSearchParams(pedido.params)}`),
      lerDocComCerteza(leitor, 'dublagens', `${rota.midia}:${rota.id}`),
    ])
    const atores = lida.dados?.atores || {}
    const elenco = [...((serie ? d.aggregate_credits?.cast : d.credits?.cast) || [])
      .filter((p) => p?.id && p?.name)
      .map((p) => ({ id: p.id, nome: p.name, personagem: p.character || seo.papelPrincipal(p.roles) || '' })),
    // os atores só do Must Watch (a wiki lista, o TMDB não tem)
    ...Object.entries(atores).filter(([id, v]) => /^mw-/.test(id) && v?.nome).map(([id, v]) => ({ id, nome: v.nome, personagem: v.personagem || '' })),
    // e os "só o personagem" (sem ator, sem nome: src/utils/pessoaLocal.js), para a página do personagem existir
    ...Object.entries(atores).filter(([id, v]) => /^mw-personagem-/.test(id) && v?.personagem).map(([id, v]) => ({ id, nome: '', personagem: v.personagem }))]
    const listaDe = (a) => (Array.isArray(atores[String(a.id)]?.lista) ? atores[String(a.id)].lista : []).filter((x) => x?.nome && !seo.naoEhNomeDePessoa(x.nome))
    const todos = seo.personagensDaObra(elenco, listaDe, (a) => atores[String(a.id)]?.personagem || null)
    const p = todos.find((x) => x.slug === rota.slug) || todos.find((x) => x.slug.startsWith(rota.slug) || rota.slug.startsWith(x.slug))
    if (!p) return { naoExiste: true }
    const nomeObra = d.title || d.name || ''
    const ano = String(d.release_date || d.first_air_date || '').slice(0, 4)
    const obra = { tipo: rota.midia, id: rota.id, nome: nomeObra, ano }
    const caminho = `/personagem/${rota.midia}/${rota.id}/${p.slug}`
    const vozes = p.dubladores.map((v) => v.nome)
    const caminhoDe = (outro) => { const r = seo.rotaPersonagem({ tipo: rota.midia, id: rota.id }, outro.nome); return r ? `/personagem/${r.params.tipo}/${r.params.id}/${r.params.slug}` : null }
    return {
      titulo: `${p.nome} em ${nomeObra}`,
      descricao: seo.descricaoDoPersonagem({ nome: p.nome, obra: nomeObra, vozes }),
      imagem: bannerDe(d.backdrop_path) || posterDe(d.poster_path),
      tituloPagina: seo.tituloDoPersonagem({ nome: p.nome, obra: nomeObra }),
      descricaoPagina: seo.descricaoDoPersonagem({ nome: p.nome, obra: nomeObra, vozes }),
      // o endereço oficial é o do slug certo (o "começa com" leva ao mesmo personagem)
      canonico: caminho,
      esquema: seo.esquemaPersonagem({
        caminho, nome: p.nome, obra,
        vozes: p.dubladores.map((v) => ({ nome: v.nome, caminho: seo.caminhoDaPessoa(v) })),
        atores: p.atores.filter((a) => /^\d+$/.test(String(a.id))),
      }),
      conteudo: seo.htmlDoPersonagem({
        personagem: p, obra,
        outros: todos.filter((x) => x.slug !== p.slug && !x.outroPapel).map((x) => ({ nome: x.nome, caminho: caminhoDe(x) })).filter((x) => x.caminho),
      }),
    }
  }

  if (rota.tipo === 'episodio') {
    const [serie, ep] = await Promise.all([
      doTmdb(`/tv/${rota.id}`, chaveTmdb),
      doTmdb(`/tv/${rota.id}/season/${rota.temporada}/episode/${rota.episodio}`, chaveTmdb),
    ])
    // nome genérico ou sem sinopse: a versão em inglês completa (como a página do app)
    const en = seo.nomeGenerico(ep.name) || !ep.overview
      ? await doTmdbEmIngles(`/tv/${rota.id}/season/${rota.temporada}/episode/${rota.episodio}`, chaveTmdb)
      : null
    const nomeEp = seo.nomeDoEpisodio(ep.name, en?.name, 0) // vazio: sem nome nenhum
    const sinopse = ep.overview || en?.overview || ''
    const nome = nomeEp ? ` · ${nomeEp}` : ''
    const base = { serieId: rota.id, serie: serie.name, temporada: rota.temporada, episodio: rota.episodio }
    return {
      titulo: `${serie.name} · T${rota.temporada} E${rota.episodio}${nome}`,
      descricao: sinopse || serie.overview,
      imagem: bannerDe(ep.still_path) || bannerDe(serie.backdrop_path),
      tipo: 'video.episode',
      // sem nome no TMDB, o app mostra "Episódio N": o mesmo aqui
      tituloPagina: seo.tituloDoEpisodio({ ...base, nome: nomeEp || `Episódio ${rota.episodio}` }),
      descricaoPagina: seo.descricaoDoEpisodio({ ...base, sinopse }),
      esquema: seo.esquemaEpisodio({ ...base, nome: nomeEp, sinopse, imagem: ep.still_path, data: ep.air_date }),
      conteudo: seo.htmlDoEpisodio({ ...base, nome: nomeEp, sinopse: sinopse || serie.overview }),
    }
  }

  if (rota.tipo === 'temporada') {
    const [serie, temp] = await Promise.all([
      doTmdb(`/tv/${rota.id}`, chaveTmdb),
      doTmdb(`/tv/${rota.id}/season/${rota.temporada}`, chaveTmdb),
    ])
    const base = { serieId: rota.id, serie: serie.name, temporada: rota.temporada }
    const en = seo.algumGenerico(temp.episodes) ? await doTmdbEmIngles(`/tv/${rota.id}/season/${rota.temporada}`, chaveTmdb) : null
    const nomeEn = new Map((en?.episodes || []).map((e) => [e.episode_number, e.name]))
    return {
      titulo: `${serie.name} · Temporada ${rota.temporada}`,
      descricao: temp.overview || serie.overview,
      imagem: bannerDe(serie.backdrop_path) || posterDe(temp.poster_path),
      tipo: 'video.tv_show',
      tituloPagina: seo.tituloDaTemporada(base),
      descricaoPagina: seo.descricaoDaTemporada({ ...base, sinopse: temp.overview || serie.overview }),
      esquema: seo.esquemaTemporada({ ...base, sinopse: temp.overview, imagem: temp.poster_path || serie.poster_path }),
      conteudo: seo.htmlDaTemporada({
        ...base, sinopse: temp.overview || serie.overview,
        episodios: (temp.episodes || []).map((e) => ({ numero: e.episode_number, nome: seo.nomeDoEpisodio(e.name, nomeEn.get(e.episode_number), 0) })),
      }),
    }
  }

  if (rota.tipo === 'pessoa' && rota.papel === 'ator') {
    // TMDB (quem tem), o índice da voz no app, a imagem própria e o complemento (a foto própria),
    // ao mesmo tempo; o que falhar fica de fora. A página fica 1 dia no CDN: a leitura é rara
    const [d, voz, previa, complemento, dublado] = await Promise.all([
      typeof rota.id === 'number' ? doTmdb(`/person/${rota.id}`, chaveTmdb).catch((erro) => (erro.status === 404 ? { naoExiste: true } : null)) : null,
      // o índice inteiro: o dividido em partes vem com as obras delas (functions/indiceDublador.js)
      lerDoc(leitor, 'dubladores', rota.id).then(async (d) => {
        if (!d) return null
        const { juntarPartes, partesDoIndice } = seo
        return require('./indiceDublador').dubladorExpandido(partesDoIndice(d) ? juntarPartes(d, await leitor.partesDoDublador(rota.id, partesDoIndice(d))) : d)
      }),
      previaPropria(rota.id).catch(() => null),
      lerDoc(leitor, 'pessoas', rota.id),
      // quem dubla este ator no Brasil ("Quem dubla Tom Hanks no Brasil?"): 1 leitura, 1 vez por dia no CDN
      lerDoc(leitor, 'atoresDublados', rota.id),
    ])
    const nome = (!d?.naoExiste && d?.name) || voz?.nome || ''
    // não existe no TMDB e não é voz do app: 404 de verdade
    if (!nome) return d?.naoExiste ? { naoExiste: true } : null
    const dublador = Boolean(voz?.obras && Object.keys(voz.obras).length)
    const vozes = dublador ? [] : seo.vozesDoAtor(dublado?.obras)
    const descricao = seo.descricaoDaPessoa({ nome, obras: voz?.obras, biografia: d?.biography, vozes })
    return {
      titulo: nome,
      descricao: descricaoDaVoz(voz?.obras) || seo.descricaoDosDubladoresDoAtor({ nome, vozes }) || d?.biography || `Filmografia de ${nome} no Must Watch: filmes, séries e a ficha da dublagem brasileira.`,
      imagem: previa?.url || posterDe(d?.profile_path),
      largura: previa ? 1200 : null,
      altura: previa ? 630 : null,
      tipo: 'profile',
      tituloPagina: seo.tituloDaPessoa({ nome, dublador, personagens: dublador ? seo.personagensDaVoz(voz.obras) : [], vozes }),
      descricaoPagina: descricao,
      esquema: seo.esquemaPessoa({ id: rota.id, nome, dublador, imagem: d?.profile_path, descricao, nascimento: d?.birthday }),
      conteudo: seo.htmlDaPessoa({ nome, descricao, biografia: d?.biography, obras: voz?.obras, vozes }),
      // a foto do topo (o LCP): a mesma que o app vai mostrar, já baixando enquanto ele sobe
      preload: seo.preloadDaFoto(seo.fotoExibidaDaPessoa(complemento, d?.profile_path)),
    }
  }

  if (rota.tipo === 'pessoa') {
    const d = await doTmdb(`/person/${rota.id}`, chaveTmdb)
    const papel = rota.papel === 'diretor' ? 'Direção' : 'Filmografia'
    const descricao = seo.descricaoDaPessoa({ nome: d.name, papel: rota.papel, biografia: d.biography })
    return {
      titulo: d.name,
      descricao: d.biography || `${papel} de ${d.name} no Must Watch: filmes, séries e a ficha da dublagem brasileira.`,
      imagem: posterDe(d.profile_path),
      tipo: 'profile',
      tituloPagina: seo.tituloDaPessoa({ nome: d.name, papel: rota.papel }),
      descricaoPagina: descricao,
      esquema: seo.esquemaPessoa({ id: rota.id, nome: d.name, papel: rota.papel, imagem: d.profile_path, descricao, nascimento: d.birthday }),
      conteudo: seo.htmlDaPessoa({ nome: d.name, descricao }),
      preload: seo.preloadDaFoto(d.profile_path),
    }
  }

  if (rota.tipo === 'estudio') {
    // o cadastro (nome escrito pelo admin) ou o resumo da rotina: 2 leituras por estúdio por dia
    // + as partes do resumo (títulos e dubladores; 1 a 3 documentos), para a lista no HTML
    const [cadastro, resumo, partes] = await Promise.all([
      lerDoc(leitor, 'estudios', rota.id),
      lerDoc(leitor, 'estudiosObras', rota.id),
      leitor.partesDoEstudio(rota.id).catch(() => []),
    ])
    const nome = cadastro?.nome || resumo?.nome
    // nem cadastro nem resumo: o estúdio não existe (404, e não a página vazia com 200)
    if (!nome) return { naoExiste: true }
    const { obras, dubladores } = seo.obrasEVozesDoEstudio(partes)
    const descricao = seo.descricaoDoEstudio({ nome, titulos: obras.size, dubladores: dubladores.size })
    return {
      // menos de 3 títulos: página fina, fora do Google até crescer (utils/textosSeo.js)
      robots: seo.robotsDoEstudio(obras.size),
      titulo: `${nome} · estúdio de dublagem`,
      descricao,
      conteudo: seo.htmlDoEstudio({ nome, descricao, partes }),
      imagem: '',
      tipo: 'website',
      tituloPagina: seo.tituloDoEstudio({ nome }),
      esquema: seo.esquemaEstudio({ id: rota.id, nome }),
    }
  }

  if (rota.tipo === 'franquia' || rota.tipo === 'colecao') return dadosDaColecao(rota, { chaveTmdb, leitor })

  if (rota.tipo === 'especial') return dadosDoEspecial(rota, { leitor })

  if (rota.tipo === 'lista') {
    const doc = await db.collection('listasPublicas').doc(rota.id).get()
    if (!doc.exists) return null
    const l = doc.data() || {}
    const total = Number(l.total || 0)
    return {
      titulo: l.nome || 'Lista',
      descricao: `${total} ${total === 1 ? 'título' : 'títulos'} na lista de ${l.dono || 'alguém'}, no Must Watch.`,
      // a capa da lista é o pôster do primeiro título; é o que ela tem de imagem
      imagem: posterDe(Array.isArray(l.capas) ? l.capas[0] : null),
      tipo: 'article',
    }
  }

  return null
}

/*
 * A página especial (especiais/{slug}: 1 leitura): o título, o subtítulo (ou o começo do texto) e
 * a cena do topo da página (a escolhida no Admin; sem ela, a do primeiro título que tem cena —
 * src/utils/especiais.js → fundoDoEspecial), e o pôster do destaque como último recurso.
 * Rascunho ou agendada para mais tarde: a prévia padrão do app (o link não adianta o que ainda não saiu).
 */
async function dadosDoEspecial(rota, { db, leitor = leitorSoDoBanco(db), agora = Date.now() }) {
  const e = await lerDoc(leitor, 'especiais', rota.id)
  if (!e?.titulo || !e.publicada || (Number(e.publicarEm) > agora)) return null
  const fundo = seo.fundoDoEspecial(e) || e.emDestaque?.fundo || null
  const poster = e.emDestaque?.poster || (e.secoes || []).flatMap((s) => s?.titulos || []).find((t) => t?.poster)?.poster || null
  const descricao = resumir(e.subtitulo || e.texto || '')
  return {
    titulo: e.titulo,
    descricao: descricao || 'Uma seleção especial do Must Watch, com a dublagem brasileira.',
    imagem: bannerDe(fundo) || posterDe(poster),
    tipo: 'website',
    tituloPagina: `${e.titulo} | Must Watch`,
    descricaoPagina: resumir([e.subtitulo, e.texto].filter(Boolean).join(' — '), 160),
    preload: fundo ? seo.preloadDoTopo(fundo) : '',
  }
}

/*
 * A franquia (a coleção do TMDB: 1 consulta) ou a coleção do Must Watch (colecoes/{slug}: 1 leitura),
 * com os mesmos números da página (src/utils/colecaoBase.js): "8 filmes · 2001 – 2011 · nota média
 * 7,8" na prévia, a cena de capa e a lista dos títulos no HTML do Google.
 */
async function dadosDaColecao(rota, { chaveTmdb, db, leitor = leitorSoDoBanco(db) }) {
  const franquia = rota.tipo === 'franquia'
  let ehFranquia = franquia // a coleção montada também pode ser do tipo franquia
  let nome = ''
  let sinopse = ''
  let fundo = null
  let numerada = true
  let titulos = []
  if (franquia) {
    const d = await doTmdb(`/collection/${rota.id}`, chaveTmdb)
    nome = seo.nomeDaFranquia(d.name)
    sinopse = d.overview || ''
    // os filmes como a página mostra (com pôster, em ordem de lançamento)
    const partes = (d.parts || []).filter((x) => x.poster_path)
      .sort((a, b) => String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')))
    titulos = partes.map((x) => ({
      chave: `filme:${x.id}`, tipo: 'filme', titulo: x.title || '', data: x.release_date || '', ano: String(x.release_date || '').slice(0, 4),
      nota: x.vote_average || null, votos: x.vote_count || 0, fundo: x.backdrop_path || null,
    }))
    fundo = d.backdrop_path || titulos.find((t) => t.fundo)?.fundo || null
  } else {
    const c = await lerDoc(leitor, 'colecoes', rota.id)
    if (!c?.nome || !Array.isArray(c.titulos) || !c.titulos.length) return { naoExiste: true }
    nome = c.nome
    sinopse = c.descricao || ''
    fundo = c.fundo || c.titulos.find((t) => t.fundo)?.fundo || null
    numerada = Boolean(c.numerada)
    titulos = c.titulos
    ehFranquia = c.tipo === 'franquia'
  }
  if (!nome || !titulos.length) return franquia ? { naoExiste: true } : null

  const lancados = titulos.filter((t) => seo.jaLancou(t))
  const unidade = seo.unidadeDosTitulos(titulos)
  const periodo = seo.periodoDe(lancados)
  const linha = seo.linhaDaColecao({ total: titulos.length, unidade, periodo, media: seo.mediaDasNotas(lancados) })
  const caminho = `/${rota.tipo}/${rota.id}`
  const descricaoPagina = seo.descricaoDaColecao({ nome, franquia: ehFranquia, total: titulos.length, unidade: unidade.varios, periodo: seo.textoDoPeriodo(periodo), sinopse })
  return {
    titulo: nome,
    // na prévia, primeiro os números (é o que faz clicar), depois a sinopse
    descricao: [linha, sinopse].filter(Boolean).join(' — '),
    imagem: bannerDe(fundo) || posterDe(titulos.find((t) => t.poster)?.poster),
    tipo: 'website',
    tituloPagina: seo.tituloDaColecao({ nome, franquia: ehFranquia }),
    descricaoPagina,
    esquema: seo.esquemaColecao({ caminho, nome, descricao: descricaoPagina, imagem: fundo, titulos, numerada }),
    preload: seo.preloadDoTopo(fundo),
    conteudo: seo.htmlDaColecao({
      nome, rotulo: ehFranquia ? 'Franquia' : 'Coleção', linha, descricao: sinopse, cabecalho: unidade.cabecalho, titulos, numerada,
    }),
  }
}

/*
 * Robôs barrados: os que só gastam banda do Hosting e não trazem visita — coleta para IA (Amazonbot,
 * GPTBot, ClaudeBot, Bytespider…) e ferramentas de SEO (Ahrefs, Semrush…). O public/robots.txt pede
 * que não entrem; aqui é a garantia para quem não respeita: 403 e nenhum byte de página (sem a
 * página, o robô também não baixa os arquivos do app). Em nov/2026 o Amazonbot passava por todas as
 * páginas de ator, uma a cada 4 s, dia e noite: ~1,2 GB por dia de Hosting.
 * Ficam liberados o Google, o Bing, os de busca/resposta das IAs (ChatGPT-User, OAI-SearchBot,
 * PerplexityBot: trazem visita) e os de prévia de link (WhatsApp, Telegram, X, Discord).
 * A lista é a mesma do robots.txt (tests/previa-link.test.mjs confere).
 */
const ROBOS_BARRADOS = [
  'Amazonbot', 'GPTBot', 'CCBot', 'ClaudeBot', 'Bytespider', 'meta-externalagent', 'meta-webindexer', 'PetalBot',
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot',
]
const PADRAO_BARRADOS = new RegExp(ROBOS_BARRADOS.join('|'), 'i')
const roboBarrado = (userAgent) => PADRAO_BARRADOS.test(String(userAgent || ''))

/* ─────────────── a função HTTP ─────────────── */

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onRequest } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const { getStorage } = require('firebase-admin/storage')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app, da Pluto e dos avisos

  /* a imagem própria da prévia de uma voz, se o admin publicou (404 = não tem) */
  async function previaPropria(id) {
    const bucket = getStorage().bucket()
    const caminho = CAMINHO_PREVIA(id)
    try {
      const [meta] = await bucket.file(caminho).getMetadata()
      return { url: urlDaPrevia(bucket.name, caminho, Date.parse(meta.updated) || meta.generation) }
    } catch (erro) {
      if (erro?.code === 404) return null
      throw erro
    }
  }

  /*
   * O app.html publicado (o index.html sem a vitrine da "/", vite.config.js → vitrineNoHtml).
   * Buscado do próprio site, e não embutido aqui, para nunca ficar velho. E conferido a cada
   * execução (If-None-Match → 304, sem baixar de novo): antes ele ficava 10 minutos na memória
   * e, num deploy do front, a página saía com o HTML anterior — os scripts com o hash antigo,
   * que já não existem (o app não abria) — e o CDN guardava isso por um dia.
   * A função só roda quando o CDN não tem a página, então a conferência quase não custa.
   */
  let htmlCache = { texto: '', etag: '' }

  async function htmlBase() {
    try {
      const r = await fetch(`${ORIGEM}/app.html`, htmlCache.etag ? { headers: { 'If-None-Match': htmlCache.etag } } : undefined)
      if (r.status === 304 && htmlCache.texto) return htmlCache.texto
      if (r.ok) {
        htmlCache = { texto: await r.text(), etag: r.headers?.get?.('etag') || '' }
        return htmlCache.texto
      }
      if (htmlCache.texto) return htmlCache.texto
      throw new Error(`app.html ${r.status}`)
    } catch (erro) {
      // o site fora do ar por um instante: o último HTML conhecido é melhor que um 500
      if (htmlCache.texto) return htmlCache.texto
      throw erro
    }
  }

  /*
   * Os dados de cada página, na memória da instância por 6 h: o CDN guarda a página por região e
   * é limpo a cada publicação do site, e os robôs de busca pedem a mesma página de vários lugares;
   * com isto, o mesmo endereço não lê o banco de novo enquanto a instância estiver de pé.
   */
  const DADOS_VALEM = 6 * 3600_000
  const MAX_DADOS = 300 // poucos: 3000 páginas guardadas estouravam a memória da instância (256 MiB)
  const dadosLidos = new Map()
  /*
   * Freio: no máximo LEITURAS_POR_MINUTO páginas que leem o banco por minuto em cada instância
   * (até 4 instâncias). Passou disso (um robô varrendo o site), a página sai sem os dados — o
   * HTML do app, sem as tags — e com cache curto, para tentar de novo depois. Sem o freio, uma
   * varredura chegou a 570 mil leituras num dia.
   */
  const LEITURAS_POR_MINUTO = 10
  const freioLigado = require('./freioDeCusto').criarLeitorDoFreio(db)
  const freio = { minuto: 0, n: 0 }
  const podeLerAgora = () => {
    const minuto = Math.floor(Date.now() / 60_000)
    if (freio.minuto !== minuto) { freio.minuto = minuto; freio.n = 0 }
    return ++freio.n <= LEITURAS_POR_MINUTO
  }
  /*
   * Robô que varre o site: pelo user-agent, ou um "Chrome comum" vindo das faixas do Google (o
   * Google abre as páginas com user-agent de navegador). Quando o freio puxa, ele leva 429 com
   * Retry-After — o código que diz "vá mais devagar", e o Google obedece —, em vez de a página
   * inteira (que ele baixaria e renderizaria, gastando o Hosting e as leituras do app).
   */
  const AGENTE_DE_ROBO = /bot\b|bot\/|crawler|spider|crawling|HeadlessChrome|Google-|meta-|Bytespider|Yandex|Baidu|Applebot/i
  const IPS_DO_GOOGLE = ['66.249.', '66.102.', '74.125.', '64.233.', '72.14.', '209.85.', '216.239.', '192.178.', '2001:4860:']
  function ehRoboVarrendo(req) {
    const agente = req.get('user-agent') || ''
    if (PREVIA_DE_LINK.test(agente)) return false
    if (AGENTE_DE_ROBO.test(agente)) return true
    // atrás do Cloudflare, o IP de quem pediu vem no cf-connecting-ip (o fastly-client-ip seria o do Cloudflare)
    const ip = String(req.get('cf-connecting-ip') || req.get('fastly-client-ip') || req.get('x-forwarded-for') || '').split(',')[0].trim().toLowerCase()
    return IPS_DO_GOOGLE.some((p) => ip.startsWith(p))
  }
  // a prévia de um link compartilhado (WhatsApp, Telegram, Discord, Facebook, X) nunca é freada
  const PREVIA_DE_LINK = /WhatsApp|TelegramBot|Discordbot|facebookexternalhit|Twitterbot|Slackbot|LinkedInBot|SkypeUriPreview|iMessage/i
  async function dadosComCache(caminho, rota, opcoes, agente = '') {
    const guardado = dadosLidos.get(caminho)
    if (guardado && Date.now() - guardado.em < DADOS_VALEM) return guardado.dados
    if (!PREVIA_DE_LINK.test(agente) && !podeLerAgora()) return { freado: true }
    const dados = await dadosDaRota(rota, opcoes)
    if (dadosLidos.size >= MAX_DADOS) dadosLidos.delete(dadosLidos.keys().next().value) // o mais antigo sai
    dadosLidos.set(caminho, { dados, em: Date.now() })
    return dados
  }

  exports.previaLink = onRequest({
    ...REGION_OPTIONS,
    secrets: [TMDB_KEY],
    memory: '512MiB', // as fichas grandes (elenco de série com centenas de pessoas) passavam dos 256
    timeoutSeconds: 20,
    // 4 instâncias × 10 páginas novas por minuto: um robô varrendo o site não passa de ~40 por
    // minuto (o resto leva 429); quase tudo que as pessoas abrem já vem do cache do CDN
    maxInstances: 4,
  }, async (req, res) => {
    // robô barrado: nada de página. no-store para o CDN não guardar o 403 e mostrá-lo a uma pessoa
    if (roboBarrado(req.get('user-agent'))) {
      res.set('Cache-Control', 'private, no-store')
      return res.status(403).send('')
    }
    // o freio de custo ligado (functions/freioDeCusto.js): robô volta depois; pessoa recebe o app sem a prévia
    // (a prévia de link compartilhado segue: ehRoboVarrendo nunca a inclui)
    const freado = await freioLigado()
    if (freado && ehRoboVarrendo(req)) {
      res.set('Cache-Control', 'private, no-store')
      res.set('Retry-After', '3600')
      return res.status(429).send('')
    }
    comCompactacao(req, res)
    let html = ''
    try {
      html = await htmlBase()
    } catch (erro) {
      // sem o HTML não há o que devolver: 500 é melhor que uma página em branco sem explicação
      logger.error(`Prévia: não deu para ler o index.html (${erro.message})`)
      return res.status(500).send('')
    }

    /*
     * Cache do CDN: um dia para a borda, cinco minutos para o navegador. É o que faz esta
     * função rodar uma vez por título por dia em vez de uma vez por visita.
     */
    res.set('Cache-Control', 'public, max-age=300, s-maxage=86400')
    res.set('Content-Type', 'text/html; charset=utf-8')

    // página que não existe: a mesma página do app (ela mostra o aviso), com 404 e noindex
    const naoExiste = () => {
      res.set('Cache-Control', 'public, max-age=300, s-maxage=3600')
      return res.status(404).send(injetarTags(html, { ...montarTags({}), robots: 'noindex,follow', canonical: '' }))
    }

    if (ehDeOutroSite(req.path)) {
      res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800')
      res.set('X-Robots-Tag', 'noindex')
      return res.status(410).send(injetarTags(html, { ...montarTags({}), robots: 'noindex,follow', canonical: '' }))
    }

    const rota = rotaDoCaminho(req.path)
    if (!rota) return res.status(200).send(html)
    // com o freio, só a prévia de link compartilhado (WhatsApp, Telegram…) ainda é montada: é rara e é o que importa
    if (freado && !PREVIA_DE_LINK.test(req.get('user-agent') || '')) {
      res.set('Cache-Control', 'public, max-age=60, s-maxage=600')
      return res.status(200).send(html)
    }

    try {
      // um leitor por pedido: a borda primeiro (functions/bordaServidor.js), o Firestore se ela falhar
      const leitor = criarLeitor(db)
      const dados = await dadosComCache(req.path, rota, { chaveTmdb: TMDB_KEY.value(), db, leitor, previaPropria }, req.get('user-agent') || '')
      if (leitor.contagem.banco) logger.info(`previa ${req.path}: ${leitor.contagem.borda} da borda, ${leitor.contagem.banco} do banco`)
      if (dados?.naoExiste) return naoExiste()
      if (dados?.freado) {
        // o freio puxou: robô leva 429 (volte depois); pessoa, a página do app sem as tags
        if (ehRoboVarrendo(req)) {
          res.set('Cache-Control', 'private, no-store')
          res.set('Retry-After', '300')
          return res.status(429).send('')
        }
        res.set('Cache-Control', 'public, max-age=60, s-maxage=600')
        return res.status(200).send(html)
      }
      if (!dados) return res.status(200).send(html)
      // o canônico próprio da página (o personagem achado pelo começo do nome) ou o caminho pedido
      const doElenco = ajustesDoElenco(req.path)
      const tags = montarTags({ ...dados, ...(doElenco ? { robots: doElenco.robots } : {}), url: `${SITE}${doElenco?.canonico || dados.canonico || req.path}` })
      return res.status(200).send(injetarTags(html, tags))
    } catch (erro) {
      // o TMDB disse que o título/episódio/pessoa não existe: 404 (o app mostra o aviso dele)
      if (erro?.status === 404) return naoExiste()
      /* título que não existe, TMDB fora do ar: devolve a página como ela é. Uma prévia feia
         é muito melhor que um link quebrado. */
      logger.warn(`Prévia: ${req.path} seguiu sem tags (${erro.message})`)
      return res.status(200).send(html)
    }
  })
}

module.exports = {
  ajustesDoElenco,
  ehDeOutroSite,
  registrar,
  rotaDoCaminho,
  dadosDaRota,
  descricaoDaVoz,
  urlDaPrevia,
  montarTags,
  injetarTags,
  resumir,
  bannerDe,
  posterDe,
  ROBOS_BARRADOS,
  roboBarrado,
}
