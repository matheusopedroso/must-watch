/*
 * O conteúdo de cada página aberta já escrito no HTML do servidor (functions/previaLink.js):
 * nome, sinopse, elenco, a dublagem brasileira, os personagens de uma voz, os títulos de um
 * estúdio — com links entre as páginas. O Google (e quem não roda JavaScript: Bing, prévias,
 * leitores) lê tudo sem depender dos ~dezenas de arquivos do app nem da API do TMDB responder
 * para o robô.
 *
 * Fica dentro do <div id="app">: quando o app sobe, o Vue troca tudo pela página normal — quem
 * é gente vê a abertura (o logo) e depois a mesma página de sempre. Se o app demorar (rede
 * lenta, robô que corta arquivos), a abertura some sozinha em alguns segundos (index.html) e
 * este conteúdo fica legível. O visual mínimo (.ssr) está no <style> do index.html.
 * Só regra; testes em tests/pagina-servidor.test.mjs.
 */
import { SIZES_CENA, srcsetBanner, srcsetFundo } from '../services/tmdb/imagens.js'
import { idLocalDe } from './pessoaLocal.js'
import { slugEstudio } from './nomeEstudio.js'
import { personagemDeDestaque } from './personagem.js'
import { caminhoDoPersonagem } from './personagensDaObra.js'
import { nomeDaFranquia } from './colecaoBase.js'
import { PAGINAS_ABERTAS, RECURSOS, SUBTITULO_VITRINE, TITULO_VITRINE } from './vitrine.js'

const MAX_ELENCO = 20
const MAX_LISTA = 120

export const escaparHtml = (t) => String(t ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const limpo = (t) => String(t || '').replace(/\s+/g, ' ').trim()
const link = (href, texto) => (href ? `<a href="${escaparHtml(href)}">${escaparHtml(texto)}</a>` : escaparHtml(texto))
const lista = (itens) => (itens.length ? `<ul>${itens.map((i) => `<li>${i}</li>`).join('')}</ul>` : '')
const secao = (titulo, corpo) => (corpo ? `<h2>${escaparHtml(titulo)}</h2>${corpo}` : '')
const paragrafo = (t) => (limpo(t) ? `<p>${escaparHtml(limpo(t))}</p>` : '')

/* o caminho da página de uma pessoa: id do TMDB, id local (mw-…) ou o id local pelo nome */
export function caminhoDaPessoa(p) {
  const id = p?.id && /^\d+$/.test(String(p.id)) ? String(p.id) : (typeof p?.local === 'string' && p.local.startsWith('mw-') ? p.local : idLocalDe(p?.nome))
  return id ? `/ator/${encodeURIComponent(id)}` : null
}

/* "filme:603" → "/titulo/filme/603" */
export const caminhoDaObra = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return (tipo === 'filme' || tipo === 'serie') && /^\d+$/.test(id || '') ? `/titulo/${tipo}/${id}` : null
}

/* a moldura: a trilha no topo e os atalhos do fim (os links que espalham a indexação) */
function moldura(corpo, trilha = []) {
  const topo = [link('/', 'Must Watch'), ...trilha.map(([href, texto]) => link(href, texto))].join(' › ')
  const rodape = [
    link('/dubladores', 'Dubladores'), link('/estudios', 'Estúdios de dublagem'), link('/redublagens', 'Redublagens'), link('/premios', 'Premiações'), link('/sobre', 'Sobre o Must Watch'),
  ].join(' · ')
  return `<div class="ssr"><nav class="ssr-trilha">${topo}</nav>${corpo}<footer class="ssr-rodape">${rodape}</footer></div>`
}

/* atores[atorId] da dublagem (formato novo { lista } e o antigo { id, nome }) → [dublador] */
const dubladoresDe = (valor) => (Array.isArray(valor?.lista) ? valor.lista : valor?.nome ? [valor] : []).filter((d) => d?.nome)

/*
 * Filme ou série. elenco: [{ id, nome, personagem }] na ordem do TMDB; atores: o mapa da dublagem
 * (dublagens/{chave}.atores); ficha: { versoes: [{ estudio, direcao, traducao, ano }] }.
 */
/*   franquia: { id, nome } do TMDB (belongs_to_collection): o link para a página da franquia, que é
 *   como o Google chega a ela */
export function htmlDaObra({ tipo, id = null, nome, ano, sinopse = '', generos = [], elenco = [], direcao = [], atores = {}, ficha = null, fundo = null, franquia = null }) {
  const serie = tipo === 'serie'
  const meta = [serie ? 'Série' : 'Filme', ano, generos.filter(Boolean).join(', ')].filter(Boolean).join(' · ')
  const topo = topoDaObra({ serie, nome, ano, generos, fundo })

  // a dublagem na ordem do elenco: "Ator (Personagem) — voz de Dublador", o personagem com link
  // para a página dele ("quem dubla o Neo"), a mesma do app (AbaElenco)
  const obra = { tipo, id }
  const vozes = elenco.filter((a) => dubladoresDe(atores?.[String(a.id)]).length).slice(0, MAX_LISTA).map((a) => {
    const personagem = personagemDeDestaque(a.personagem) || limpo(a.personagem)
    const quem = dubladoresDe(atores[String(a.id)]).map((d) => link(caminhoDaPessoa(d), limpo(d.nome))).join(', ')
    return `${link(`/ator/${a.id}`, limpo(a.nome))}${personagem ? ` (${link(caminhoDoPersonagem(obra, personagem), personagem)})` : ''} — voz de ${quem}`
  })

  // a ficha: estúdio (link para a página dele), direção de dublagem e tradução
  const fichas = (Array.isArray(ficha?.versoes) ? ficha.versoes : []).map((v) => {
    const partes = []
    const estudio = limpo(String(v?.estudio || '').split(/\s+-\s+|\s*\(|\s*\//)[0])
    if (estudio) partes.push(`Estúdio: ${link(slugEstudio(estudio) ? `/estudio/${slugEstudio(estudio)}` : null, estudio)}`)
    if (v?.ano) partes.push(`Ano: ${escaparHtml(String(v.ano))}`)
    if (limpo(v?.direcao)) partes.push(`Direção de dublagem: ${escaparHtml(limpo(v.direcao))}`)
    if (limpo(v?.traducao)) partes.push(`Tradução: ${escaparHtml(limpo(v.traducao))}`)
    return partes.join(' · ')
  }).filter(Boolean)

  const corpo = [
    // com o topo (imagem), o título e o resumo ficam nele
    topo ? '' : `<h1>${escaparHtml(limpo(nome))}${ano ? ` (${escaparHtml(String(ano))})` : ''}</h1>`,
    topo ? '' : `<p class="ssr-meta">${escaparHtml(meta)}</p>`,
    paragrafo(sinopse),
    franquia?.id && nomeDaFranquia(franquia.nome)
      ? `<p>Faz parte da franquia ${link(`/franquia/${Number(franquia.id)}`, nomeDaFranquia(franquia.nome))}</p>` : '',
    secao('Dublagem brasileira', lista(vozes) + lista(fichas)),
    secao('Elenco', lista(elenco.slice(0, MAX_ELENCO).map((a) => {
      const personagem = personagemDeDestaque(a.personagem) || limpo(a.personagem)
      return `${link(`/ator/${a.id}`, limpo(a.nome))}${personagem ? ` como ${escaparHtml(personagem)}` : ''}`
    }))),
    secao(serie ? 'Criação' : 'Direção', lista(direcao.slice(0, 8).map((p) => link(`/diretor/${p.id}`, limpo(p.nome))))),
  ].join('')
  return topo + moldura(corpo)
}

const BASE_IMAGEM = 'https://image.tmdb.org/t/p/'
/*
 * O topo do título no HTML, com o MESMO desenho e a MESMA imagem do topo da página no celular
 * (components/titulo/HeroGaleria.vue: a 1ª cena, 16:9 na largura toda, srcset 780/1280): é a
 * primeira pintura de quem visita, e a imagem já é o "maior conteúdo" (LCP) — quando o app monta,
 * a dele vem do cache e tem o mesmo tamanho. Antes a tela ficava vazia até o app buscar o TMDB.
 * Em tela larga (<source>), a versão que a cena do topo da página pede (srcsetBanner): a mesma do
 * preload, para o computador não baixar duas.
 */
function topoDaObra({ serie, nome, ano, generos = [], fundo }) {
  if (!fundo || !/^\/[\w.-]+$/.test(fundo)) return ''
  const resumo = [ano, generos.filter(Boolean).slice(0, 3).join(', ')].filter(Boolean).join(' · ')
  return [
    '<header class="ssr-topo-titulo">',
    `<picture><source media="(min-width: 561px)" srcset="${srcsetBanner(fundo)}" sizes="${SIZES_CENA}">`,
    `<img class="ssr-cena" src="${BASE_IMAGEM}w780${fundo}" srcset="${srcsetFundo(fundo)}" sizes="100vw" width="1280" height="720" fetchpriority="high" alt=""></picture>`,
    '<div class="ssr-topo-info">',
    `<span class="ssr-chip">${serie ? 'Série' : 'Filme'}</span>`,
    `<h1>${escaparHtml(limpo(nome))}</h1>`,
    resumo ? `<p class="ssr-meta">${escaparHtml(resumo)}</p>` : '',
    '</div></header>',
  ].join('')
}

/*
 * O personagem numa obra: quem dubla (com o estúdio), quem faz no original, os outros personagens
 * da mesma obra (os links que levam o Google às outras páginas de personagem) e a obra.
 *   personagem: { nome, original, atores: [{ id, nome }], dubladores: [{ id|local|nome, estudio }] }
 *   obra: { tipo, id, nome, ano } · outros: [{ nome, caminho }]
 */
export function htmlDoPersonagem({ personagem, obra, outros = [] }) {
  const caminhoObra = `/titulo/${obra.tipo}/${obra.id}`
  const nomeObra = `${limpo(obra.nome)}${obra.ano ? ` (${String(obra.ano)})` : ''}` // a trilha escapa
  const vozes = personagem.dubladores.slice(0, MAX_LISTA).map((d) => {
    const estudio = limpo(String(d?.estudio || '').split(/\s+-\s+|\s*\(|\s*\//)[0])
    return `${link(caminhoDaPessoa(d), limpo(d.nome))}${estudio ? ` — ${link(slugEstudio(estudio) ? `/estudio/${slugEstudio(estudio)}` : null, estudio)}` : ''}`
  })
  const atores = personagem.atores.filter((a) => a.nome).map((a) => link(/^\d+$/.test(String(a.id)) ? `/ator/${a.id}` : null, limpo(a.nome)))
  const corpo = [
    `<h1>${escaparHtml(limpo(personagem.nome))}</h1>`,
    `<p class="ssr-meta">Em ${link(caminhoObra, limpo(obra.nome))}${obra.ano ? ` (${escaparHtml(String(obra.ano))})` : ''}${personagem.original ? ` · no original, ${escaparHtml(limpo(personagem.original))}` : ''}</p>`,
    vozes.length ? `<p>No Brasil, ${escaparHtml(limpo(personagem.nome))} é dublado por ${personagem.dubladores.slice(0, 3).map((d) => escaparHtml(limpo(d.nome))).join(', ')}.</p>` : '',
    secao('Vozes no Brasil', lista(vozes)),
    secao('No original', lista(atores)),
    secao(`Outros personagens de ${limpo(obra.nome)}`, lista(outros.slice(0, MAX_ELENCO).map((o) => link(o.caminho, limpo(o.nome))))),
  ].join('')
  return moldura(corpo, [[caminhoObra, nomeObra]])
}

/*
 * Pessoa. obras: dubladores/{id}.obras (o que ela dublou: { chave, titulo, ano, personagem, atorNome });
 * descricao: o texto da página (utils/textosSeo.js).
 */
export function htmlDaPessoa({ nome, descricao = '', biografia = '', obras = {}, vozes = [] }) {
  // ator do TMDB: quem dubla no Brasil (vozesDoAtor, de utils/textosSeo.js)
  const dubladores = vozes.slice(0, MAX_LISTA).map((v) => {
    const caminho = caminhoDaPessoa(v)
    const nomeVoz = caminho ? link(caminho, limpo(v.nome)) : escaparHtml(limpo(v.nome))
    return `${nomeVoz} — ${v.total} ${v.total === 1 ? 'título' : 'títulos'}`
  })
  const vistos = new Set()
  const itens = Object.values(obras && typeof obras === 'object' ? obras : {})
    .filter((o) => o?.titulo && caminhoDaObra(o.chave))
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    .filter((o) => {
      const chave = `${o.chave}|${o.personagem || ''}`
      return vistos.has(chave) ? false : vistos.add(chave)
    })
    .slice(0, MAX_LISTA)
    .map((o) => {
      const personagem = personagemDeDestaque(o.personagem)
      const ator = limpo(o.atorNome)
      const nomePapel = personagem ? link(caminhoDoPersonagem({ chave: o.chave }, personagem), personagem) : ''
      const papel = personagem ? ` — ${nomePapel}${ator ? ` (${escaparHtml(ator)})` : ''}` : ator ? ` — dublando ${escaparHtml(ator)}` : ''
      return `${link(caminhoDaObra(o.chave), limpo(o.titulo))}${o.ano ? ` (${escaparHtml(String(o.ano).slice(0, 4))})` : ''}${papel}`
    })
  const corpo = [
    `<h1>${escaparHtml(limpo(nome))}</h1>`,
    paragrafo(descricao),
    limpo(biografia) && limpo(biografia) !== limpo(descricao) ? paragrafo(biografia) : '',
    secao('Personagens dublados', lista(itens)),
    secao(`Quem dubla ${limpo(nome)} no Brasil`, lista(dubladores)),
  ].join('')
  return moldura(corpo, itens.length ? [['/dubladores', 'Dubladores']] : [])
}

/* estúdio: as partes de estudiosObras/{slug} (obras e dubladores) */
/* as partes do resumo do estúdio → { obras: Map(chave → obra), dubladores: Map(id → dublador) } */
export function obrasEVozesDoEstudio(partes = []) {
  const obras = new Map()
  const dubladores = new Map()
  for (const p of partes) {
    for (const [chave, o] of Object.entries(p?.obras || {})) if (o?.titulo && caminhoDaObra(chave)) obras.set(chave, o)
    for (const [id, d] of Object.entries(p?.dubladores || {})) if (d?.nome) dubladores.set(id, d)
  }
  return { obras, dubladores }
}

export function htmlDoEstudio({ nome, descricao = '', partes = [] }) {
  const { obras, dubladores } = obrasEVozesDoEstudio(partes)
  const titulos = [...obras.entries()]
    .sort(([, a], [, b]) => String(b.ano || '').localeCompare(String(a.ano || '')))
    .slice(0, MAX_LISTA)
    .map(([chave, o]) => `${link(caminhoDaObra(chave), limpo(o.titulo))}${o.ano ? ` (${escaparHtml(String(o.ano).slice(0, 4))})` : ''}`)
  const vozes = [...dubladores.entries()]
    .sort(([, a], [, b]) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
    .slice(0, MAX_LISTA)
    .map(([id, d]) => link(caminhoDaPessoa({ id: /^\d+$/.test(id) ? id : null, local: id, nome: d.nome }), limpo(d.nome)))
  // os personagens marcantes da casa (parte 0 do resumo, functions/vinculos.js): link para cada um
  const marcantes = (partes.find((p) => Array.isArray(p?.marcantes))?.marcantes || []).map((m) => {
    const caminho = caminhoDoPersonagem({ chave: m?.o }, m?.k)
    const titulo = limpo(obras.get(m?.o)?.titulo)
    return caminho ? `${link(caminho, limpo(m.n || m.k))}${titulo ? ` em ${escaparHtml(titulo)}` : ''}` : ''
  }).filter(Boolean)
  const corpo = [
    `<h1>${escaparHtml(limpo(nome))}</h1>`,
    '<p class="ssr-meta">Estúdio de dublagem</p>',
    paragrafo(descricao),
    secao('Personagens marcantes', lista(marcantes)),
    secao('Títulos dublados', lista(titulos)),
    secao('Dubladores', lista(vozes)),
  ].join('')
  return moldura(corpo, [['/estudios', 'Estúdios de dublagem']])
}

/*
 * A franquia ou a coleção: o nome, a linha ("8 filmes · 2001 – 2011 · nota média 7,8"), a
 * descrição e os títulos com link (numerados quando a ordem importa).
 *   titulos: [{ chave, titulo, ano }]
 */
export function htmlDaColecao({ nome, rotulo = 'Franquia', linha = '', descricao = '', cabecalho = 'Os títulos', titulos = [], numerada = false }) {
  const itens = titulos.slice(0, MAX_LISTA)
    .map((t) => `${link(caminhoDaObra(t.chave), limpo(t.titulo))}${t.ano ? ` (${escaparHtml(String(t.ano).slice(0, 4))})` : ''}`)
  const listaDosTitulos = itens.length
    ? (numerada ? `<ol>${itens.map((i) => `<li>${i}</li>`).join('')}</ol>` : lista(itens))
    : ''
  const corpo = [
    `<h1>${escaparHtml(limpo(nome))}</h1>`,
    `<p class="ssr-meta">${escaparHtml([rotulo, linha].filter(Boolean).join(' · '))}</p>`,
    paragrafo(descricao),
    secao(cabecalho, listaDosTitulos),
  ].join('')
  return moldura(corpo)
}

export function htmlDaTemporada({ serieId, serie, temporada, sinopse = '', episodios = [] }) {
  const itens = episodios.slice(0, MAX_LISTA).map((e) =>
    link(`/episodio/${serieId}/${temporada}/${e.numero}`, `${e.numero}. ${limpo(e.nome) || `Episódio ${e.numero}`}`))
  const corpo = [
    `<h1>${escaparHtml(limpo(serie))}: ${escaparHtml(String(temporada))}ª temporada</h1>`,
    paragrafo(sinopse),
    secao('Episódios', lista(itens)),
  ].join('')
  return moldura(corpo, [[`/titulo/serie/${serieId}`, limpo(serie)]])
}

export function htmlDoEpisodio({ serieId, serie, temporada, episodio, nome = '', sinopse = '' }) {
  const corpo = [
    `<h1>${escaparHtml(limpo(serie))} T${escaparHtml(String(temporada))}E${escaparHtml(String(episodio))}${limpo(nome) ? `: ${escaparHtml(limpo(nome))}` : ''}</h1>`,
    paragrafo(sinopse),
  ].join('')
  return moldura(corpo, [[`/titulo/serie/${serieId}`, limpo(serie)], [`/serie/${serieId}/temporada/${temporada}`, `${temporada}ª temporada`]])
}

/* as primeiras vozes do elenco ([{ dublador, personagem }]) para a description (utils/textosSeo.js);
   o personagem com o nome da dublagem brasileira quando a ficha tem (utils/personagemDublado.js) */
export const vozesDaDublagem = (elenco = [], atores = {}) => elenco
  .map((a) => ({ dublador: dubladoresDe(atores?.[String(a.id)])[0]?.nome, personagem: atores?.[String(a.id)]?.personagem || a.personagem }))
  .filter((v) => v.dublador)
  .slice(0, 8)

/*
 * A vitrine (a "/"): vai no index.html na hora do build (vite.config.js → vitrineNoHtml), não
 * pela função — a "/" é um arquivo estático no Hosting. Sem leitura nenhuma.
 * É a PRIMEIRA PINTURA de quem visita: o topo sai com o mesmo desenho do topo da VitrineView
 * (estilo .ssr-vitrine no index.html + as classes globais do app, como .btn-principal e .tag-credito), então
 * o título aparece na hora — antes, a tela ficava no logo até o app inteiro subir (o "LCP" do
 * Google passava de 13 s no celular). Quando o app monta, troca pela mesma tela, agora viva.
 */
export function htmlDaVitrine() {
  const recursos = RECURSOS.map((r) => `<li><h3>${escaparHtml(r.titulo)}</h3><p>${escaparHtml(r.texto)}</p></li>`).join('')
  const atalhos = PAGINAS_ABERTAS.map((p) => `<a class="tag-credito link" href="${escaparHtml(p.para)}">${escaparHtml(p.rotulo)}</a>`).join('')
  return [
    '<div class="ssr-vitrine">',
    '<header class="ssr-topo"><a href="/" aria-label="Must Watch, início"><img src="/must-watch-logo.svg" alt="Must Watch" width="74" height="32"></a>',
    '<a class="btn-secundario medio" href="/entrar">Entrar</a></header>',
    '<section class="ssr-hero"><div class="ssr-conteudo">',
    '<span class="ssr-selo">Beta fechado</span>',
    // o fim do título com o mesmo desenho do app (dourado, PALAVRAS_VITRINE[0]): a mesma caixa
    // de quando o app monta — o título do HTML continua sendo o "maior conteúdo" (LCP), sem esperar o JS
    `<h1>${escaparHtml(TITULO_VITRINE).replace(/seus (.+)$/, 'seus<br><span class="ssr-palavra">$1</span>')}</h1>`,
    `<p class="ssr-texto">${escaparHtml(SUBTITULO_VITRINE)}</p>`,
    '<div class="ssr-acoes"><a class="btn-principal" href="/entrar?lista=1">Pedir convite</a>',
    '<a class="btn-secundario" href="/entrar">Já tenho convite</a></div>',
    `<nav class="ssr-acoes" aria-label="Atalhos para explorar">${atalhos}</nav>`,
    '</div></section>',
    '<section class="ssr-recursos"><h2>Filmes e séries com a dublagem brasileira no centro</h2>',
    `<ul>${recursos}</ul></section>`,
    '</div>',
  ].join('')
}

/*
 * O preload da imagem grande do topo do título (a que costuma ser o LCP do Core Web Vitals): ela
 * vem de um CSS/JS que só roda depois do app subir, então o navegador a descobre tarde. Com o
 * preload no HTML ela começa a baixar junto com o resto. Os mesmos tamanhos que a página pede
 * (senão o navegador baixa duas — antes, o computador largo baixava a w1280 do preload e o original):
 *   celular (≤560) → a 1ª cena da galeria (components/titulo/HeroGaleria.vue: srcsetFundo, sizes 100vw)
 *   tablet e computador → a cena nítida (.hero-cena de DetalhesView e PaginaColecao: srcsetBanner, SIZES_CENA)
 */
/*
 * O preload da foto do topo da página da pessoa (o LCP dela): a mesma que a página mostra
 * (utils/fotoPessoa.js), nos mesmos tamanhos que PessoaView pede (srcsetFoto e o sizes de lá) —
 * senão o navegador baixaria duas. A foto própria (um link completo) vai inteira.
 */
export function preloadDaFoto(foto) {
  const atributos = 'rel="preload" as="image" fetchpriority="high" referrerpolicy="no-referrer"'
  if (typeof foto !== 'string') return ''
  if (/^\/[\w.-]+$/.test(foto)) {
    const base = 'https://image.tmdb.org/t/p/'
    const srcset = [185, 342, 500, 780].map((w) => `${base}w${w}${foto} ${w}w`).join(', ')
    return `<link ${atributos} imagesrcset="${srcset}" imagesizes="(max-width: 560px) 100vw, 260px">`
  }
  if (/^https:\/\/[^\s"'<>]+$/.test(foto)) return `<link ${atributos} href="${foto}">`
  return ''
}

export function preloadDoTopo(fundo) {
  if (!fundo || !/^\/[\w.-]+$/.test(fundo)) return ''
  const atributos = 'rel="preload" as="image" fetchpriority="high"'
  return [
    `<link ${atributos} media="(max-width: 560px)" imagesrcset="${srcsetFundo(fundo)}" imagesizes="100vw">`,
    `<link ${atributos} media="(min-width: 561px)" imagesrcset="${srcsetBanner(fundo)}" imagesizes="${SIZES_CENA}">`,
  ].join('\n')
}
