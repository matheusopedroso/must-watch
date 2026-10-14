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
 * Este arquivo tem a parte pura (ler a rota, montar e injetar as tags) separada da busca,
 * que é o que os testes cobrem.
 */
const TMDB_API = 'https://api.themoviedb.org/3'
const IMAGEM = 'https://image.tmdb.org/t/p'
const SITE = 'https://mustwatch.com.br' // o mesmo de src/utils/dominio.js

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
function rotaDoCaminho(caminho) {
  const limpo = String(caminho || '').split('?')[0].replace(/\/+$/, '')
  let m

  if ((m = /^\/titulo\/(filme|serie)\/(\d+)$/.exec(limpo))) return { tipo: 'titulo', midia: m[1], id: Number(m[2]) }
  if ((m = /^\/episodio\/(\d+)\/(\d+)\/(\d+)$/.exec(limpo))) {
    return { tipo: 'episodio', id: Number(m[1]), temporada: Number(m[2]), episodio: Number(m[3]) }
  }
  if ((m = /^\/serie\/(\d+)\/temporada\/(\d+)$/.exec(limpo))) return { tipo: 'temporada', id: Number(m[1]), temporada: Number(m[2]) }
  if ((m = /^\/(ator|diretor)\/(\d+)$/.exec(limpo))) return { tipo: 'pessoa', papel: m[1], id: Number(m[2]) }
  if ((m = /^\/lista\/([A-Za-z0-9_-]{1,120})$/.exec(limpo))) return { tipo: 'lista', id: m[1] }
  return null
}

/*
 * As tags, já com o texto pronto. Fica separado da busca porque é o que mais muda de ideia
 * (texto, emoji, formato) e é o que os testes olham.
 */
function montarTags({ titulo, descricao, imagem, url, tipo = 'website' }) {
  const t = titulo ? `${titulo} — Must Watch` : 'Must Watch — filmes e séries com a dublagem brasileira'
  const d = resumir(descricao) || 'Descubra o que assistir e quem dá voz aos personagens: dubladores, estúdios e a ficha da dublagem de cada título.'
  const img = imagem || `${SITE}/og-image.png`
  // as medidas saem do tamanho pedido ao TMDB (ver injetarTags)
  const banner = img.includes('/w1280')
  const poster = img.includes('/w780')
  return {
    titulo: t,
    descricao: d,
    imagem: img,
    url: url || SITE,
    tipo,
    largura: banner ? 1280 : poster ? 780 : null,
    altura: banner ? 720 : poster ? 1170 : null,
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
  saida = trocar(saida, 'name', 'description', tags.descricao)
  // o alt das tags fixas fala do logo; com o banner da obra ele passa a mentir
  saida = trocar(saida, 'property', 'og:image:alt', tags.titulo)
  /* as medidas declaradas são as do og-image.png (1200x630). Trocando a imagem sem trocar
     as medidas, parte das redes recorta errado — então elas acompanham o tamanho pedido
     ao TMDB: w1280 é 1280 de largura e 720 de altura no banner, 1170 no pôster (2:3). */
  if (tags.largura) saida = trocar(saida, 'property', 'og:image:width', String(tags.largura))
  if (tags.altura) saida = trocar(saida, 'property', 'og:image:height', String(tags.altura))
  // o <title> também, para a aba e para quem copia o link em ferramentas que leem só ele
  saida = saida.replace(/<title>[^<]*<\/title>/i, `<title>${escapar(tags.titulo)}</title>`)
  return saida
}

/* ─────────────── a busca de cada tipo de página ─────────────── */

async function doTmdb(caminho, chave, params = '') {
  const r = await fetch(`${TMDB_API}${caminho}?api_key=${chave}&language=pt-BR${params}`)
  if (!r.ok) throw new Error(`TMDB ${r.status} em ${caminho}`)
  return r.json()
}

async function dadosDaRota(rota, { chaveTmdb, db }) {
  if (rota.tipo === 'titulo') {
    const d = await doTmdb(`/${rota.midia === 'serie' ? 'tv' : 'movie'}/${rota.id}`, chaveTmdb)
    const nome = d.title || d.name || ''
    const ano = String(d.release_date || d.first_air_date || '').slice(0, 4)
    return {
      titulo: ano ? `${nome} (${ano})` : nome,
      descricao: d.overview,
      imagem: bannerDe(d.backdrop_path) || posterDe(d.poster_path),
      tipo: rota.midia === 'serie' ? 'video.tv_show' : 'video.movie',
    }
  }

  if (rota.tipo === 'episodio') {
    const [serie, ep] = await Promise.all([
      doTmdb(`/tv/${rota.id}`, chaveTmdb),
      doTmdb(`/tv/${rota.id}/season/${rota.temporada}/episode/${rota.episodio}`, chaveTmdb),
    ])
    const nome = ep.name ? ` · ${ep.name}` : ''
    return {
      titulo: `${serie.name} · T${rota.temporada} E${rota.episodio}${nome}`,
      descricao: ep.overview || serie.overview,
      imagem: bannerDe(ep.still_path) || bannerDe(serie.backdrop_path),
      tipo: 'video.episode',
    }
  }

  if (rota.tipo === 'temporada') {
    const [serie, temp] = await Promise.all([
      doTmdb(`/tv/${rota.id}`, chaveTmdb),
      doTmdb(`/tv/${rota.id}/season/${rota.temporada}`, chaveTmdb),
    ])
    return {
      titulo: `${serie.name} · Temporada ${rota.temporada}`,
      descricao: temp.overview || serie.overview,
      imagem: bannerDe(serie.backdrop_path) || posterDe(temp.poster_path),
      tipo: 'video.tv_show',
    }
  }

  if (rota.tipo === 'pessoa') {
    const d = await doTmdb(`/person/${rota.id}`, chaveTmdb)
    const papel = rota.papel === 'diretor' ? 'Direção' : 'Filmografia'
    return {
      titulo: d.name,
      descricao: d.biography || `${papel} de ${d.name} no Must Watch: filmes, séries e a ficha da dublagem brasileira.`,
      imagem: posterDe(d.profile_path),
      tipo: 'profile',
    }
  }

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

/* ─────────────── a função HTTP ─────────────── */

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onRequest } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app, da Pluto e dos avisos

  /*
   * O index.html publicado. Buscado do próprio site (e não embutido aqui) para nunca ficar
   * velho: um template copiado para dentro das functions envelhece no primeiro deploy do
   * front e ninguém percebe, porque a página continua abrindo.
   */
  let htmlCache = { texto: '', em: 0 }
  const VALIDADE_HTML_MS = 10 * 60 * 1000

  async function htmlBase() {
    if (htmlCache.texto && Date.now() - htmlCache.em < VALIDADE_HTML_MS) return htmlCache.texto
    const r = await fetch(`${SITE}/index.html`)
    if (!r.ok) throw new Error(`index.html ${r.status}`)
    const texto = await r.text()
    htmlCache = { texto, em: Date.now() }
    return texto
  }

  exports.previaLink = onRequest({
    ...REGION_OPTIONS,
    secrets: [TMDB_KEY],
    memory: '256MiB',
    timeoutSeconds: 20,
    maxInstances: 10,
  }, async (req, res) => {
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

    const rota = rotaDoCaminho(req.path)
    if (!rota) return res.status(200).send(html)

    try {
      const dados = await dadosDaRota(rota, { chaveTmdb: TMDB_KEY.value(), db })
      if (!dados) return res.status(200).send(html)
      const tags = montarTags({ ...dados, url: `${SITE}${req.path}` })
      return res.status(200).send(injetarTags(html, tags))
    } catch (erro) {
      /* título que não existe, TMDB fora do ar: devolve a página como ela é. Uma prévia feia
         é muito melhor que um link quebrado. */
      logger.warn(`Prévia: ${req.path} seguiu sem tags (${erro.message})`)
      return res.status(200).send(html)
    }
  })
}

module.exports = {
  registrar,
  rotaDoCaminho,
  dadosDaRota,
  montarTags,
  injetarTags,
  resumir,
  bannerDe,
  posterDe,
}
