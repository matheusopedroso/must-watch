/*
 * SEO num lugar só: o título da aba, a descrição, o endereço canônico e os dados estruturados
 * (schema.org) de cada página. Quem usa:
 *   - o app, quando a página carrega (utils/seo.js)
 *   - o servidor, no HTML que o Google baixa (functions/previaLink.js, pelo utils/paraServidor.js)
 * Os dois montam o MESMO texto: o robô vê no HTML cru o que ele vai ver depois de rodar o app.
 *
 * Por que "dubladores" no título: nas buscas genéricas ("Duna", "Duna onde assistir") o IMDb, o
 * JustWatch e os streamings ganham. O que só o Must Watch responde é a dublagem: "dubladores de
 * Duna", "quem dubla o Zoro", "voz brasileira do Bob Esponja". O título fala essa língua.
 * Só regra; testes em tests/textos-seo.test.mjs.
 */
import { ordenarPorDestaque, personagemDeDestaque } from './personagem'
import { naoEhNomeDePessoa } from './nomeDePessoa'

export const SITE = 'https://mustwatch.com.br' // o mesmo de utils/dominio.js
export const NOME_SITE = 'Must Watch'
const TMDB_IMAGEM = 'https://image.tmdb.org/t/p'

const comMarca = (texto) => `${texto} | ${NOME_SITE}`
const limpo = (texto) => String(texto || '').replace(/\s+/g, ' ').trim()
const juntar = (nomes) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] || '')
const sem = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)))

/* corta no espaço, antes do limite (o Google mostra ~155 caracteres da descrição) */
export function resumir(texto, limite = 160) {
  const t = limpo(texto)
  if (t.length <= limite) return t
  const corte = t.slice(0, limite - 1)
  return `${corte.slice(0, corte.lastIndexOf(' ')) || corte}…`
}

/* caminho do TMDB ("/abc.jpg") ou link completo → link completo */
export function imagemCompleta(caminho, tamanho = 'w780') {
  if (!caminho) return ''
  return /^https?:\/\//i.test(caminho) ? caminho : `${TMDB_IMAGEM}/${tamanho}${caminho}`
}

/*
 * O endereço canônico: o oficial, sem ?parâmetros e sem a barra do fim. "?secao=trabalhos",
 * "?aba=elenco", "?nome=…" são a mesma página; com eles no canônico o Google via várias cópias.
 */
export function canonicalDe(caminho = '/') {
  const so = String(caminho || '/').split(/[?#]/)[0].replace(/\/+$/, '')
  return `${SITE}${so || '/'}`
}

/* ─────────────── títulos e descrições ─────────────── */

export const nomeComAno = (nome, ano) => (ano ? `${limpo(nome)} (${String(ano).slice(0, 4)})` : limpo(nome))

/* filme ou série */
export const tituloDaObra = ({ nome, ano }) => comMarca(`${nomeComAno(nome, ano)}: dubladores, elenco e onde assistir`)

/* vozes: [{ dublador, personagem }] as primeiras do elenco (o app tem; o servidor ainda não) */
export function descricaoDaObra({ nome, sinopse = '', vozes = [] }) {
  const destaque = vozes.filter((v) => v?.dublador).slice(0, 3)
    .map((v) => (v.personagem ? `${limpo(v.dublador)} (${personagemDeDestaque(v.personagem) || limpo(v.personagem)})` : limpo(v.dublador)))
  const inicio = destaque.length
    ? `Dublagem de ${limpo(nome)}: ${juntar(destaque)}.`
    : `${limpo(nome)}: onde assistir, elenco e dublagem brasileira.`
  return resumir(`${inicio} ${limpo(sinopse)}`)
}

export const tituloDaTemporada = ({ serie, temporada }) => comMarca(`${limpo(serie)}: ${temporada}ª temporada, episódios e dublagem`)
export const descricaoDaTemporada = ({ serie, temporada, sinopse = '' }) =>
  resumir(limpo(sinopse) || `Todos os episódios da ${temporada}ª temporada de ${limpo(serie)}, com elenco, dublagem brasileira e onde assistir.`)

export function tituloDoEpisodio({ serie, temporada, episodio, nome }) {
  const ep = `T${temporada}E${episodio}`
  return comMarca(nome ? `${limpo(serie)} ${ep}: ${limpo(nome)}` : `${limpo(serie)} ${ep}`)
}
export const descricaoDoEpisodio = ({ serie, temporada, episodio, sinopse = '' }) =>
  resumir(limpo(sinopse) || `Episódio ${episodio} da ${temporada}ª temporada de ${limpo(serie)}: elenco, dublagem e onde assistir.`)

/*
 * Os personagens de uma voz (dubladores/{id}.obras), os mais reconhecidos primeiro
 * (utils/personagem.js), 1 vez por nome (com o título mais curto: "Bob Esponja", não "Bob
 * Esponja: O Filme") → [{ personagem, titulo }]
 */
export function personagensDaVoz(obras = {}) {
  const vistos = new Set()
  const lista = ordenarPorDestaque((Array.isArray(obras) ? obras : Object.values(obras && typeof obras === 'object' ? obras : {}))
    .map((o) => ({ ...o, personagem: personagemDeDestaque(o?.personagem) }))
    .filter((o) => o.personagem && o.titulo)
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    .filter((o) => {
      const chave = `${o.personagem.toLowerCase()}|${o.chave || o.titulo}`
      return vistos.has(chave) ? false : vistos.add(chave)
    }), { obra: (o) => o.chave || o.titulo })
  const porNome = new Map()
  for (const o of lista) {
    const chave = o.personagem.toLowerCase()
    const atual = porNome.get(chave)
    if (!atual || String(o.titulo).length < String(atual.titulo).length) porNome.set(chave, o)
  }
  return [...porNome.values()].map((o) => ({ personagem: o.personagem, titulo: limpo(o.titulo) }))
}

/*
 * Quem dubla um ator do TMDB (atoresDublados/{id}.obras: [{ chave, titulo, lista: [dublador] }])
 * → [{ id, local, nome, total }], quem dublou mais títulos primeiro. Sem "Por identificar".
 */
export function vozesDoAtor(obras = {}) {
  const porVoz = new Map()
  const lista = Array.isArray(obras) ? obras : Object.values(obras && typeof obras === 'object' ? obras : {})
  for (const o of lista) {
    const vistos = new Set()
    for (const d of Array.isArray(o?.lista) ? o.lista : []) {
      const nome = limpo(d?.nome)
      if (!nome || naoEhNomeDePessoa(nome)) continue
      const chave = d.id ? `id:${d.id}` : `nome:${nome.toLowerCase()}`
      if (vistos.has(chave)) continue
      vistos.add(chave)
      const atual = porVoz.get(chave) || { id: d.id || null, local: d.local || null, nome, total: 0 }
      atual.total += 1
      porVoz.set(chave, atual)
    }
  }
  return [...porVoz.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/*
 * Pessoa: o título fala a busca de cada caso.
 *   - dublador: "Wendel Bezerra, voz de Goku e Bob Esponja" ("voz do Goku", "quem dubla o Goku")
 *   - ator do TMDB com dublagem no app: "Quem dubla Tom Hanks no Brasil?" ("dublador do Tom Hanks")
 *   - sem nada disso: filmes e séries
 * personagens: personagensDaVoz(obras); vozes: vozesDoAtor(…)
 */
const LIMITE_TITULO = 62 // o Google corta perto de 60 caracteres (a marca vem depois)
export function tituloDaPessoa({ nome, papel = 'ator', dublador = false, personagens = [], vozes = [] }) {
  const n = limpo(nome)
  if (papel === 'diretor') return comMarca(`${n}: filmes e séries que dirigiu`)
  if (dublador) {
    const nomes = personagens.map((p) => limpo(p?.personagem || p)).filter(Boolean)
    for (const qtd of [2, 1]) {
      if (nomes.length < qtd) continue
      const texto = `${n}, voz de ${juntar(nomes.slice(0, qtd))}`
      if (texto.length <= LIMITE_TITULO) return comMarca(texto)
    }
    return comMarca(`${n}: personagens dublados e trabalhos`)
  }
  if (vozes.length) return comMarca(`Quem dubla ${n} no Brasil? Dubladores e filmes`)
  return comMarca(`${n}: filmes, séries e dubladores no Brasil`)
}

/*
 * O texto de uma voz com os personagens dela: "Voz brasileira de Lula Molusco (Bob Esponja), Zoro
 * (One Piece) e Ash (Pokémon), e de mais 37 personagens. Veja todos no Must Watch." null sem personagem.
 */
export function descricaoDaVoz(obras = {}) {
  const todos = personagensDaVoz(obras)
  if (!todos.length) return null
  const nomes = todos.slice(0, 3).map((o) => `${o.personagem} (${o.titulo})`)
  const resto = todos.length - nomes.length
  return `Voz brasileira de ${juntar(nomes)}${resto > 0 ? `, e de mais ${resto} ${resto === 1 ? 'personagem' : 'personagens'}` : ''}. Veja todos no Must Watch.`
}

/* vozes: vozesDoAtor(…) → "Os dubladores brasileiros de Tom Hanks: Marco Ribeiro (12 títulos)…" */
export function descricaoDosDubladoresDoAtor({ nome, vozes = [] }) {
  if (!vozes.length) return null
  const primeiras = vozes.slice(0, 3).map((v) => `${v.nome} (${v.total} ${v.total === 1 ? 'título' : 'títulos'})`)
  const resto = vozes.length - primeiras.length
  return resumir(`Quem dubla ${limpo(nome)} no Brasil: ${juntar(primeiras)}${resto > 0 ? ` e mais ${resto}` : ''}. Veja a voz brasileira em cada filme e série no Must Watch.`)
}

export function descricaoDaPessoa({ nome, papel = 'ator', obras = null, biografia = '', vozes = [] }) {
  const voz = obras ? descricaoDaVoz(obras) : null
  if (voz) return voz
  const dubladores = papel === 'diretor' ? null : descricaoDosDubladoresDoAtor({ nome, vozes })
  if (dubladores) return dubladores
  if (limpo(biografia)) return resumir(biografia)
  return papel === 'diretor'
    ? `Filmes e séries dirigidos por ${limpo(nome)}, com a dublagem brasileira de cada um, no Must Watch.`
    : `Filmes e séries de ${limpo(nome)} e quem dá voz a ${limpo(nome)} no Brasil, no Must Watch.`
}

/*
 * Estúdio com menos de 3 títulos no app é página fina (o Google marcou como soft 404): fica fora
 * do Google e do mapa do site até ganhar títulos. Os links dela continuam valendo (follow).
 */
export const MINIMO_TITULOS_ESTUDIO = 3
export const robotsDoEstudio = (titulos = 0) => (Number(titulos) >= MINIMO_TITULOS_ESTUDIO ? 'index,follow' : 'noindex,follow')

export const tituloDoEstudio = ({ nome }) => comMarca(`${limpo(nome)}: estúdio de dublagem, títulos e dubladores`)
export const descricaoDoEstudio = ({ nome, titulos = 0, dubladores = 0 }) => {
  const numeros = [titulos ? `${titulos} ${titulos === 1 ? 'título' : 'títulos'}` : '', dubladores ? `${dubladores} ${dubladores === 1 ? 'dublador' : 'dubladores'}` : ''].filter(Boolean)
  return resumir(`Os filmes e séries dublados pelo estúdio ${limpo(nome)}${numeros.length ? ` (${juntar(numeros)})` : ''} e as vozes de cada um, no Must Watch.`)
}

/*
 * A franquia (a coleção do TMDB, /franquia/:id) e a coleção do Must Watch (/colecao/:slug).
 * unidade: "filmes" / "séries" / "títulos"; periodo: "2001 – 2011" (utils/colecaoBase.js)
 */
export const tituloDaColecao = ({ nome, franquia = true }) =>
  comMarca(`${limpo(nome)}: ${franquia ? 'a franquia completa, em ordem,' : 'a coleção completa'} e quem dubla`)
export function descricaoDaColecao({ nome, franquia = true, total = 0, unidade = 'filmes', periodo = '', sinopse = '' }) {
  if (limpo(sinopse)) return resumir(sinopse)
  const quando = periodo ? ` (${periodo})` : ''
  return resumir(franquia
    ? `Os ${total} ${unidade} de ${limpo(nome)}${quando} em ordem, com a média das notas e quem dubla cada personagem, no Must Watch.`
    : `${limpo(nome)}: ${total} ${unidade}${quando} reunidos pelo Must Watch, com a média das notas e quem dubla cada personagem.`)
}

/* ─────────────── dados estruturados (schema.org, JSON-LD) ─────────────── */

const pessoaLd = (p, papel = 'ator') => sem({
  '@type': 'Person',
  name: limpo(p?.nome),
  url: p?.id ? `${SITE}/${papel === 'diretor' ? 'diretor' : 'ator'}/${p.id}` : undefined,
})

/* trilha "Início › Filmes › Duna" (o Google mostra no lugar do endereço) */
export function migalhas(itens = []) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: itens.filter((i) => i?.nome).map((i, n) => sem({ '@type': 'ListItem', position: n + 1, name: limpo(i.nome), item: i.caminho ? canonicalDe(i.caminho) : undefined })),
  }
}

/* vários blocos num script só */
export const grafo = (...blocos) => ({ '@context': 'https://schema.org', '@graph': blocos.filter(Boolean) })

/*
 * Filme ou série. data: "AAAA-MM-DD" (lançamento ou estreia); elenco/direcao: [{ id, nome }]
 * (só os primeiros: o Google não precisa da lista inteira).
 */
export function esquemaObra({ tipo, id, nome, data = '', sinopse = '', imagem = '', generos = [], elenco = [], direcao = [], temporadas = null }) {
  const caminho = `/titulo/${tipo}/${id}`
  const serie = tipo === 'serie'
  return grafo(
    sem({
      '@type': serie ? 'TVSeries' : 'Movie',
      '@id': `${canonicalDe(caminho)}#obra`,
      name: limpo(nome),
      url: canonicalDe(caminho),
      description: resumir(sinopse, 300) || undefined,
      image: imagemCompleta(imagem) || undefined,
      [serie ? 'startDate' : 'datePublished']: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : undefined,
      genre: generos.map(limpo).filter(Boolean),
      actor: elenco.slice(0, 10).map((p) => pessoaLd(p)),
      [serie ? 'creator' : 'director']: direcao.slice(0, 5).map((p) => pessoaLd(p, 'diretor')),
      numberOfSeasons: serie && temporadas ? Number(temporadas) : undefined,
    }),
    migalhas([{ nome: 'Início', caminho: '/' }, { nome: limpo(nome), caminho }]),
  )
}

export function esquemaEpisodio({ serieId, serie, temporada, episodio, nome = '', sinopse = '', imagem = '', data = '' }) {
  const caminho = `/episodio/${serieId}/${temporada}/${episodio}`
  return grafo(
    sem({
      '@type': 'TVEpisode',
      name: limpo(nome) || `Episódio ${episodio}`,
      url: canonicalDe(caminho),
      description: resumir(sinopse, 300) || undefined,
      image: imagemCompleta(imagem) || undefined,
      episodeNumber: Number(episodio),
      datePublished: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : undefined,
      partOfSeason: { '@type': 'TVSeason', seasonNumber: Number(temporada), url: canonicalDe(`/serie/${serieId}/temporada/${temporada}`) },
      partOfSeries: { '@type': 'TVSeries', name: limpo(serie), url: canonicalDe(`/titulo/serie/${serieId}`) },
    }),
    migalhas([
      { nome: 'Início', caminho: '/' },
      { nome: limpo(serie), caminho: `/titulo/serie/${serieId}` },
      { nome: `${temporada}ª temporada`, caminho: `/serie/${serieId}/temporada/${temporada}` },
      { nome: limpo(nome) || `Episódio ${episodio}`, caminho },
    ]),
  )
}

export function esquemaTemporada({ serieId, serie, temporada, sinopse = '', imagem = '' }) {
  const caminho = `/serie/${serieId}/temporada/${temporada}`
  return grafo(
    sem({
      '@type': 'TVSeason',
      name: `${temporada}ª temporada`,
      seasonNumber: Number(temporada),
      url: canonicalDe(caminho),
      description: resumir(sinopse, 300) || undefined,
      image: imagemCompleta(imagem) || undefined,
      partOfSeries: { '@type': 'TVSeries', name: limpo(serie), url: canonicalDe(`/titulo/serie/${serieId}`) },
    }),
    migalhas([{ nome: 'Início', caminho: '/' }, { nome: limpo(serie), caminho: `/titulo/serie/${serieId}` }, { nome: `${temporada}ª temporada`, caminho }]),
  )
}

/* pessoa: sameAs no TMDB ajuda o Google a ligar a página à pessoa certa (homônimos) */
export function esquemaPessoa({ id, nome, papel = 'ator', dublador = false, imagem = '', descricao = '', nascimento = '' }) {
  const caminho = `/${papel === 'diretor' ? 'diretor' : 'ator'}/${id}`
  const doTmdb = /^\d+$/.test(String(id))
  return grafo(
    sem({
      '@type': 'Person',
      '@id': `${canonicalDe(caminho)}#pessoa`,
      name: limpo(nome),
      url: canonicalDe(caminho),
      image: imagemCompleta(imagem, 'w500') || undefined,
      description: resumir(descricao, 300) || undefined,
      birthDate: /^\d{4}-\d{2}-\d{2}$/.test(nascimento) ? nascimento : undefined,
      sameAs: doTmdb ? [`https://www.themoviedb.org/person/${id}`] : undefined,
    }),
    // o Google pede o link em todo degrau menos o último: só quem dubla tem a lista de cima
    migalhas(dublador && papel !== 'diretor'
      ? [{ nome: 'Início', caminho: '/' }, { nome: 'Dubladores', caminho: '/dubladores' }, { nome: limpo(nome), caminho }]
      : [{ nome: 'Início', caminho: '/' }, { nome: limpo(nome), caminho }]),
  )
}

/*
 * O personagem numa obra (/personagem/{tipo}/{id}/{slug}): a busca é "quem dubla o Neo",
 * "dublador do Goku". vozes: os nomes dos dubladores.
 */
export const tituloDoPersonagem = ({ nome, obra }) => comMarca(`${limpo(nome)} em ${limpo(obra)}: quem dubla no Brasil`)
export function descricaoDoPersonagem({ nome, obra, vozes = [] }) {
  const primeiras = vozes.filter(Boolean).slice(0, 3).map(limpo)
  const resto = vozes.length - primeiras.length
  if (!primeiras.length) return resumir(`${limpo(nome)} em ${limpo(obra)}: a dublagem brasileira no Must Watch.`)
  return resumir(`A voz brasileira de ${limpo(nome)} em ${limpo(obra)}: ${juntar(primeiras)}${resto > 0 ? ` e mais ${resto}` : ''}. Veja os dubladores, o estúdio e os outros personagens no Must Watch.`)
}
/* a página fala de uma obra (about) e cita quem dubla e quem atua (mentions), com a trilha */
export function esquemaPersonagem({ caminho, nome, obra = {}, vozes = [], atores = [] }) {
  const caminhoObra = `/titulo/${obra.tipo}/${obra.id}`
  return grafo(
    sem({
      '@type': 'WebPage',
      '@id': `${canonicalDe(caminho)}#pagina`,
      name: `${limpo(nome)} em ${limpo(obra.nome)}`,
      url: canonicalDe(caminho),
      about: sem({ '@type': obra.tipo === 'serie' ? 'TVSeries' : 'Movie', name: limpo(obra.nome), url: canonicalDe(caminhoObra) }),
      mentions: [
        ...vozes.filter((v) => v?.nome && v?.caminho).map((v) => ({ '@type': 'Person', name: limpo(v.nome), url: canonicalDe(v.caminho) })),
        ...atores.filter((a) => a?.nome && a?.id).map((a) => ({ '@type': 'Person', name: limpo(a.nome), url: canonicalDe(`/ator/${a.id}`) })),
      ],
    }),
    migalhas([{ nome: 'Início', caminho: '/' }, { nome: limpo(obra.nome), caminho: caminhoObra }, { nome: limpo(nome), caminho }]),
  )
}

export function esquemaEstudio({ id, nome }) {
  const caminho = `/estudio/${id}`
  return grafo(
    sem({ '@type': 'Organization', '@id': `${canonicalDe(caminho)}#estudio`, name: limpo(nome), url: canonicalDe(caminho), description: `Estúdio de dublagem ${limpo(nome)}` }),
    migalhas([{ nome: 'Início', caminho: '/' }, { nome: 'Estúdios', caminho: '/estudios' }, { nome: limpo(nome), caminho }]),
  )
}

/*
 * A franquia ou a coleção: a lista dos títulos (o Google entende como lista, na ordem quando ela
 * importa). titulos: [{ chave: "filme:671", titulo }]
 */
export function esquemaColecao({ caminho, nome, descricao = '', imagem = '', titulos = [], numerada = false }) {
  const itens = titulos.filter((t) => /^(filme|serie):\d+$/.test(String(t?.chave || '')) && t.titulo).slice(0, 50)
  return grafo(
    sem({
      '@type': 'ItemList',
      '@id': `${canonicalDe(caminho)}#colecao`,
      name: limpo(nome),
      description: limpo(descricao),
      url: canonicalDe(caminho),
      image: imagemCompleta(imagem, 'w1280'),
      numberOfItems: titulos.length,
      itemListOrder: numerada ? 'https://schema.org/ItemListOrderAscending' : 'https://schema.org/ItemListUnordered',
      itemListElement: itens.map((t, n) => {
        const [tipo, id] = t.chave.split(':')
        return { '@type': 'ListItem', position: n + 1, name: limpo(t.titulo), url: canonicalDe(`/titulo/${tipo}/${id}`) }
      }),
    }),
    migalhas([{ nome: 'Início', caminho: '/' }, { nome: limpo(nome), caminho }]),
  )
}
