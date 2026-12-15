/*
 * SEO no navegador: título da aba, description, canônico, Open Graph e dados estruturados de cada
 * página, trocados quando ela carrega. Os textos e os dados estruturados vêm de utils/textosSeo.js,
 * os mesmos que o servidor põe no HTML cru (functions/previaLink.js): o Google vê a mesma coisa
 * antes e depois de rodar o app.
 *
 *   seoPadrao(route.meta)                 rotas sem dados (router/index.js, a cada navegação)
 *   seoMidia(midia, vozes)                título (vozes: [{ dublador, personagem }], quando chegam)
 *   seoTemporada / seoEpisodio / seoPessoa / seoEstudio
 *   seoNaoEncontrado()                    página de erro: noindex
 */
import {
  canonicalDe, imagemCompleta, resumir,
  tituloDaObra, descricaoDaObra, esquemaObra,
  tituloDaTemporada, descricaoDaTemporada, esquemaTemporada,
  tituloDoEpisodio, descricaoDoEpisodio, esquemaEpisodio,
  tituloDaPessoa, descricaoDaPessoa, esquemaPessoa, personagensDaVoz, vozesDoAtor,
  tituloDoEstudio, descricaoDoEstudio, esquemaEstudio, robotsDoEstudio,
  tituloDaColecao, descricaoDaColecao, esquemaColecao,
  tituloDoPersonagem, descricaoDoPersonagem,
  NOME_SITE,
} from '@/utils/textosSeo'

export const TITULO_PADRAO = 'Must Watch — filmes e séries com a dublagem brasileira'
export const DESCRICAO_PADRAO = 'Descubra o que assistir e quem dá voz aos personagens: dubladores, estúdios e a ficha da dublagem de cada título.'

const temDocumento = () => typeof document !== 'undefined'

function garantirMeta(nome, conteudo, atributo = 'name') {
  let el = document.head.querySelector(`meta[${atributo}="${nome}"]`)
  if (!conteudo) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(atributo, nome)
    document.head.appendChild(el)
  }
  el.setAttribute('content', conteudo)
}

function garantirCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

// o mesmo atributo do script que o servidor põe (troca em vez de duplicar)
function atualizarEstruturado(dados) {
  document.head.querySelectorAll('script[data-must-watch-schema]').forEach((el) => el.remove())
  if (!dados) return
  const script = document.createElement('script')
  script.type = 'application/ld+json'
  script.dataset.mustWatchSchema = 'true'
  script.textContent = JSON.stringify(dados)
  document.head.appendChild(script)
}

export function definirSeo({
  titulo = TITULO_PADRAO,
  descricao = DESCRICAO_PADRAO,
  imagem = '',
  tipo = 'website',
  robots = 'index,follow',
  estruturado = null,
  caminho = '', // o canônico de outra página (a do elenco aponta para o título); sem ele, o endereço aberto
} = {}) {
  if (!temDocumento()) return
  const canonical = canonicalDe(caminho || window.location.pathname)
  const desc = resumir(descricao)

  document.documentElement.lang = 'pt-BR'
  document.title = titulo
  garantirMeta('description', desc)
  garantirMeta('robots', robots)
  garantirMeta('og:title', titulo, 'property')
  garantirMeta('og:description', desc, 'property')
  garantirMeta('og:type', tipo, 'property')
  garantirMeta('og:url', canonical, 'property')
  garantirMeta('og:site_name', NOME_SITE, 'property')
  garantirMeta('og:locale', 'pt_BR', 'property')
  garantirMeta('twitter:title', titulo)
  garantirMeta('twitter:description', desc)
  if (imagem) {
    garantirMeta('og:image', imagem, 'property')
    garantirMeta('twitter:image', imagem)
  }
  garantirCanonical(canonical)
  atualizarEstruturado(estruturado)
}

/* rota sem dados próprios: o título e a description do route.meta */
export function seoPadrao(meta = {}) {
  definirSeo({ titulo: meta.title || TITULO_PADRAO, descricao: meta.description || DESCRICAO_PADRAO, robots: meta.robots || 'index,follow' })
}

/* o endereço não existe (título apagado do TMDB, link quebrado): fora do Google */
export function seoNaoEncontrado(titulo = 'Página não encontrada') {
  definirSeo({ titulo: `${titulo} | ${NOME_SITE}`, robots: 'noindex,follow' })
}

/*
 * vozes: [{ dublador, personagem }] — as primeiras do elenco de dublagem, quando já carregaram.
 * elenco: a página do elenco completo (/titulo/…/elenco): o título diz que é o elenco, e ela fica fora da busca
 * com o canônico do título (é a mesma obra; a busca leva à página do título).
 */
export function seoMidia(midia, vozes = [], opcoes = {}) {
  if (!midia?.titulo) return
  definirSeo(dadosDoSeoDaObra(midia, vozes, opcoes))
}
export function dadosDoSeoDaObra(midia, vozes = [], { elenco = false } = {}) {
  return {
    ...(elenco ? { robots: 'noindex,follow', caminho: `/titulo/${midia.tipo}/${midia.id}` } : {}),
    titulo: elenco ? `Elenco de ${midia.titulo}${midia.ano ? ` (${midia.ano})` : ''}: atores e dubladores | ${NOME_SITE}` : tituloDaObra({ nome: midia.titulo, ano: midia.ano }),
    descricao: descricaoDaObra({ nome: midia.titulo, sinopse: midia.sinopse, vozes }),
    imagem: imagemCompleta(midia.fundo, 'w1280') || imagemCompleta(midia.poster),
    tipo: midia.tipo === 'serie' ? 'video.tv_show' : 'video.movie',
    estruturado: esquemaObra({
      tipo: midia.tipo,
      id: midia.id,
      nome: midia.titulo,
      data: midia.data,
      sinopse: midia.sinopse,
      imagem: midia.poster,
      generos: midia.generos || [],
      elenco: midia.elenco || [],
      direcao: midia.direcaoPessoas || [],
      temporadas: midia.temporadas,
    }),
  }
}

export function seoTemporada({ serieId, serie, temporada, sinopse = '', imagem = '' }) {
  if (!serie) return
  const base = { serieId, serie, temporada }
  definirSeo({
    titulo: tituloDaTemporada(base),
    descricao: descricaoDaTemporada({ ...base, sinopse }),
    imagem: imagemCompleta(imagem),
    tipo: 'video.tv_show',
    estruturado: esquemaTemporada({ ...base, sinopse, imagem }),
  })
}

export function seoEpisodio(episodio, serie, temporada, numero) {
  if (!episodio) return
  const base = { serieId: serie?.id, serie: serie?.name || 'Série', temporada, episodio: numero }
  definirSeo({
    titulo: tituloDoEpisodio({ ...base, nome: episodio.nome }),
    descricao: descricaoDoEpisodio({ ...base, sinopse: episodio.sinopse }),
    imagem: imagemCompleta(episodio.imagem, 'w1280'),
    tipo: 'video.episode',
    estruturado: serie?.id ? esquemaEpisodio({ ...base, nome: episodio.nome, sinopse: episodio.sinopse, imagem: episodio.imagem, data: episodio.data }) : null,
  })
}

/*
 * obras: as dublagens da pessoa (o que ela dublou), para o "Fulano, voz de Goku…";
 * dubladoresDoAtor: quem dubla o ator (atoresDublados), para o "Quem dubla Tom Hanks no Brasil?"
 */
export function seoPessoa(pessoa, papel = 'ator', obras = [], dubladoresDoAtor = []) {
  if (!pessoa?.nome) return
  const dublador = obras.length > 0
  const vozes = dublador || papel === 'diretor' ? [] : vozesDoAtor(dubladoresDoAtor)
  const descricao = descricaoDaPessoa({ nome: pessoa.nome, papel, obras: dublador ? obras : null, biografia: pessoa.biografia, vozes })
  definirSeo({
    titulo: tituloDaPessoa({ nome: pessoa.nome, papel, dublador, personagens: dublador ? personagensDaVoz(obras) : [], vozes }),
    descricao,
    imagem: imagemCompleta(pessoa.foto, 'w500'),
    tipo: 'profile',
    estruturado: esquemaPessoa({ id: pessoa.id, nome: pessoa.nome, papel, dublador, imagem: pessoa.foto, descricao, nascimento: pessoa.nascimento }),
  })
}

export function seoEstudio({ id, nome, titulos = 0, dubladores = 0 }) {
  if (!nome) return
  definirSeo({
    titulo: tituloDoEstudio({ nome }),
    descricao: descricaoDoEstudio({ nome, titulos, dubladores }),
    robots: robotsDoEstudio(titulos),
    estruturado: esquemaEstudio({ id, nome }),
  })
}

/*
 * A página da franquia ou da coleção (components/colecao/PaginaColecao.vue): os mesmos textos do
 * HTML do servidor (functions/previaLink.js), de utils/textosSeo.js.
 */
export function seoColecao({ franquia = true, caminho = '', nome, total = 0, unidade = 'filmes', periodo = '', sinopse = '', imagem = '', titulos = [], numerada = false }) {
  if (!nome) return
  const descricao = descricaoDaColecao({ nome, franquia, total, unidade, periodo, sinopse })
  definirSeo({
    titulo: tituloDaColecao({ nome, franquia }),
    descricao,
    imagem: imagemCompleta(imagem, 'w1280'),
    estruturado: caminho ? esquemaColecao({ caminho, nome, descricao, imagem, titulos, numerada }) : null,
  })
}

/*
 * A página do personagem (views/PersonagemView.vue): "Nami em One Piece: quem dubla no Brasil" e as
 * vozes na descrição — a pergunta que as pessoas fazem no Google.
 */
export function seoPersonagem({ nome, obra, vozes = [], imagem = '' }) {
  if (!nome || !obra) return
  // os mesmos textos do HTML do servidor (functions/previaLink.js): utils/textosSeo.js
  definirSeo({ titulo: tituloDoPersonagem({ nome, obra }), descricao: descricaoDoPersonagem({ nome, obra, vozes }), imagem })
}
