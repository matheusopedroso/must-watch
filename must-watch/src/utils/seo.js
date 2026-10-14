import { origemPublica } from '@/utils/dominio'

const SITE_NAME = 'Must Watch'
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/'

function urlImagem(caminho, tamanho = 'w1280') {
  if (!caminho) return ''
  if (/^https?:\/\//i.test(caminho)) return caminho
  return `${TMDB_IMAGE}${tamanho}${caminho}`
}

function garantirMeta(name, content, atributo = 'name') {
  if (!content) return
  let el = document.head.querySelector(`meta[${atributo}="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(atributo, name)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function garantirLink(rel, href) {
  if (!href) return
  let el = document.head.querySelector(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

function garantirOg(prop, content) {
  garantirMeta(prop, content, 'property')
}

function atualizarEstruturado(dados) {
  const antigo = document.head.querySelector('script[data-must-watch-schema]')
  antigo?.remove()
  if (!dados) return

  const script = document.createElement('script')
  script.type = 'application/ld+json'
  script.dataset.mustWatchSchema = 'true'
  script.textContent = JSON.stringify(dados)
  document.head.appendChild(script)
}

export function definirSeo({
  titulo = 'Must Watch — Filmes e Séries',
  descricao = 'Descubra filmes e séries, acompanhe o que você já assistiu, avalie títulos e encontre onde assistir no Brasil.',
  imagem = '',
  tipo = 'website',
  robots = 'index,follow',
  estruturado = null,
} = {}) {
  if (typeof document === 'undefined') return

  document.documentElement.lang = 'pt-BR'
  document.title = titulo

  const url = window.location.href
  // canonical no endereço oficial: o antigo não concorre com o novo na busca do Google
  const canonical = new URL(window.location.pathname + window.location.search, origemPublica()).href

  garantirMeta('description', descricao)
  garantirMeta('robots', robots)
  garantirOg('og:title', titulo)
  garantirOg('og:description', descricao)
  garantirOg('og:type', tipo)
  garantirOg('og:url', url)
  garantirOg('og:site_name', SITE_NAME)
  garantirOg('og:locale', 'pt_BR')
  garantirMeta('twitter:card', imagem ? 'summary_large_image' : 'summary')
  garantirMeta('twitter:title', titulo)
  garantirMeta('twitter:description', descricao)

  if (imagem) {
    garantirOg('og:image', imagem)
    garantirMeta('twitter:image', imagem)
  } else {
    document.head.querySelector('meta[property="og:image"]')?.remove()
    document.head.querySelector('meta[name="twitter:image"]')?.remove()
  }

  garantirLink('canonical', canonical)
  atualizarEstruturado(estruturado)
}

export function seoMidia(midia) {
  if (!midia) return
  const descricaoBase = midia.sinopse?.trim()
  const descricao = descricaoBase
    ? `${midia.titulo}: ${descricaoBase}`
    : `Veja informações, elenco, avaliações e onde assistir ${midia.titulo} no Must Watch.`
  const imagem = urlImagem(midia.fundo || midia.poster)

  definirSeo({
    titulo: `${midia.titulo} — Must Watch`,
    descricao: descricao.slice(0, 160),
    imagem,
    tipo: 'video.movie',
    estruturado: {
      '@context': 'https://schema.org',
      '@type': midia.tipo === 'serie' ? 'TVSeries' : 'Movie',
      name: midia.titulo,
      description: descricaoBase || undefined,
      image: imagem || undefined,
      dateCreated: midia.ano ? `${midia.ano}-01-01` : undefined,
      url: window.location.href,
      isFamilyFriendly: !midia.adulto,
    },
  })
}

export function seoPessoa(pessoa, tipoPessoa = 'ator') {
  if (!pessoa) return
  const descricaoBase = pessoa.biografia?.trim()
  const descricao = descricaoBase
    ? descricaoBase
    : `Veja a filmografia, biografia e trabalhos de ${pessoa.nome} no Must Watch.`
  definirSeo({
    titulo: `${pessoa.nome} — ${tipoPessoa === 'diretor' ? 'Direção' : 'Filmografia'} | Must Watch`,
    descricao: descricao.slice(0, 160),
    imagem: urlImagem(pessoa.foto, 'w500'),
    tipo: 'profile',
    estruturado: {
      '@context': 'https://schema.org',
      '@type': 'Person',
      jobTitle: tipoPessoa === 'diretor' ? 'Diretor' : undefined,
      name: pessoa.nome,
      image: pessoa.foto || undefined,
      description: descricaoBase || undefined,
      url: window.location.href,
    },
  })
}

export function seoEpisodio(episodio, serie, temporada, numero) {
  if (!episodio) return
  const nomeSerie = serie?.name || 'Série'
  const titulo = `${nomeSerie} — T${temporada}E${numero}: ${episodio.nome || 'Episódio'} — Must Watch`
  const descricao = episodio.sinopse?.trim()
    || `Veja informações, elenco e avaliações de ${nomeSerie}, temporada ${temporada}, episódio ${numero}, no Must Watch.`
  const imagem = urlImagem(episodio.imagem)

  definirSeo({
    titulo,
    descricao: descricao.slice(0, 160),
    imagem,
    tipo: 'video.episode',
    estruturado: {
      '@context': 'https://schema.org',
      '@type': 'TVEpisode',
      name: episodio.nome || `Episódio ${numero}`,
      description: episodio.sinopse || undefined,
      image: imagem || undefined,
      episodeNumber: Number(numero),
      partOfSeason: {
        '@type': 'TVSeason',
        seasonNumber: Number(temporada),
        partOfSeries: { '@type': 'TVSeries', name: nomeSerie },
      },
      url: window.location.href,
    },
  })
}
