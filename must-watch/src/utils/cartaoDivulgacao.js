/*
 * Cartões de divulgação do Must Watch (Admin → Divulgação): imagens prontas para postar sobre
 * o app, no mesmo visual dos cartões de título e de dublador. O desenho fica em
 * services/cartaoDivulgacao.js; aqui, só o que entra (testável sem canvas).
 *
 * Três modelos, cada um com textos que dá para editar antes de gerar:
 *   app      o que é o Must Watch, com pôsteres em alta e três recursos
 *   numeros  o tamanho da base (títulos com dublagem, dubladores, estúdios)
 *   voz      uma voz (da semana ou qualquer outra) com os personagens que ela dublou
 *   estudio  um estúdio com o logo, quantos títulos e vozes e alguns títulos dublados lá (o cartão
 *            para o contato com o estúdio: Divulgação → Contatos → "Cartão")
 *   versoes  as dublagens brasileiras de um mesmo título, lado a lado (estúdio, ano e vozes)
 *   convite  um convite para alguém: o código e o QR que abre o link de entrada (Admin → Convites
 *            e Lista de espera levam para cá com o código já preenchido)
 *   lista    "Peça seu convite": o QR abre a lista de espera, com o canal (?ref=) para Admin → Canais
 * Formatos: feed (4:5), story (9:16) e quadrado (1:1).
 *
 * Carrossel (Admin → Divulgação → Carrossel): os mesmos modelos em sequência, numerados ("2/4 →"),
 * no feed ou no quadrado — slidesDoCarrossel() — e a legenda sugerida para o post.
 * Testes em tests/cartao-divulgacao.test.mjs.
 */
import { DOMINIO, SITE } from '@/utils/dominio'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { estudioUnicoDaVersao } from '@/utils/estudiosDublagem'
import { elencoDaVersao } from '@/utils/versoesDublagem'
import { ordenarPorDestaque, personagemDeDestaque } from '@/utils/personagem'
import { idDaPessoa } from '@/utils/pessoaLocal'

export const FORMATOS = {
  feed: { rotulo: 'Feed (4:5)', largura: 1080, altura: 1350 },
  story: { rotulo: 'Story (9:16)', largura: 1080, altura: 1920 },
  quadrado: { rotulo: 'Quadrado (1:1)', largura: 1080, altura: 1080 },
  // a imagem do link da página da voz no WhatsApp/Facebook/X (functions/previaLink.js): deitada, 1.91:1
  link: { rotulo: 'Prévia do link', largura: 1200, altura: 630, modelos: ['voz'] },
}
/* os formatos que o modelo aceita (a prévia do link só existe para uma voz) */
export const formatosDoModelo = (modelo) => Object.fromEntries(Object.entries(FORMATOS).filter(([, f]) => !f.modelos || f.modelos.includes(modelo)))

export const CORES = [
  { id: 'dourado', rotulo: 'Dourado', cor: '#e9b649' },
  { id: 'menta', rotulo: 'Menta', cor: '#5cc8a8' },
  { id: 'coral', rotulo: 'Coral', cor: '#f08a6c' },
  { id: 'lavanda', rotulo: 'Lavanda', cor: '#a78bfa' },
]

export const RECURSOS_DO_APP = [
  'Quem dublou cada personagem, episódio a episódio',
  'Onde assistir, nos streamings que você assina',
  'Aviso quando a sua voz favorita dublar algo novo',
]

export const MODELOS = [
  {
    id: 'app',
    rotulo: 'O app',
    titulo: 'A dublagem brasileira no centro',
    subtitulo: '',
    texto: 'Descubra filmes e séries e saiba quem deu voz a cada personagem.',
    chamada: 'Beta fechado · peça seu convite',
  },
  {
    id: 'numeros',
    rotulo: 'Números',
    titulo: 'Quem dublou o que você assiste',
    subtitulo: '',
    texto: 'Uma base que cresce toda semana, título a título.',
    chamada: 'Descubra no Must Watch',
  },
  {
    id: 'convite',
    rotulo: 'Convite',
    titulo: '{para}, seu convite chegou',
    subtitulo: '',
    texto: 'O app de filmes e séries com a dublagem brasileira no centro. Aponte a câmera para o QR ou use o código na tela de entrada.',
    chamada: 'Válido por 30 dias',
  },
  {
    id: 'versoes',
    rotulo: 'Dublagens de um título',
    titulo: '{titulo}',
    subtitulo: '{n} dublagens brasileiras',
    texto: 'Cada versão com o seu estúdio e as suas vozes. Com qual você cresceu?',
    chamada: 'Compare no Must Watch',
  },
  {
    id: 'voz',
    rotulo: 'Uma voz',
    titulo: '{nome}',
    subtitulo: 'Uma voz, muitos personagens',
    texto: 'Alguns dos personagens que ganharam essa voz no Brasil.',
    chamada: 'Veja todos no Must Watch',
  },
  {
    id: 'estudio',
    rotulo: 'Um estúdio',
    titulo: '{nome}',
    subtitulo: '{titulos} títulos · {vozes} vozes',
    texto: 'Alguns dos títulos dublados no estúdio.',
    chamada: 'Veja todos no Must Watch',
  },
  {
    id: 'lista',
    rotulo: 'Peça seu convite',
    titulo: 'Quer entrar no beta?',
    subtitulo: '',
    texto: 'Entre na lista de espera e receba o seu convite. Aponte a câmera para o QR ou use o link da bio.',
    chamada: 'Convites abrindo aos poucos',
  },
]
export const modeloPorId = (id) => MODELOS.find((m) => m.id === id) || MODELOS[0]

/* o link da lista de espera, curto (/convite/instagram: router → utils/listaEspera.js destinoDoConvite),
   com o canal para Admin → Canais */
export const linkDaLista = (canal = 'instagram') => {
  const ref = String(canal || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `${SITE}/convite${ref ? `/${ref}` : ''}`
}

export const MAX_POSTERES_MOSAICO = 20
export const MAX_OBRAS_DA_VOZ = 6
export const MAX_VERSOES_CARTAO = 3
export const VOZES_POR_VERSAO = 3

/*
 * Número de divulgação: arredondado para baixo e com "+" — "12.300+" é verdade amanhã também,
 * "12.347" deixa de ser na próxima importação. Abaixo de 100, o número exato.
 */
export function numeroDeDivulgacao(n) {
  const v = Math.floor(Number(n) || 0)
  if (v <= 0) return null
  if (v < 100) return v.toLocaleString('pt-BR')
  const passo = v < 1000 ? 10 : 100
  return `${(Math.floor(v / passo) * passo).toLocaleString('pt-BR')}+`
}

/* os números da base: { cobertura: { obras, dubladores }, dubladores, estudios } → [{ valor, rotulo }] */
export function numerosDaBase({ cobertura = null, dubladores = 0, estudios = 0 } = {}) {
  return [
    { n: cobertura?.obras, rotulo: 'TÍTULOS COM DUBLAGEM' },
    { n: Math.max(Number(cobertura?.dubladores) || 0, Number(dubladores) || 0), rotulo: 'VOZES BRASILEIRAS' },
    { n: estudios, rotulo: 'ESTÚDIOS DE DUBLAGEM' },
  ]
    .map((x) => ({ valor: numeroDeDivulgacao(x.n), rotulo: x.rotulo }))
    .filter((x) => x.valor)
}

/* pôsteres para o mosaico, sem repetir e sem vazio */
export const posteresDoMosaico = (itens = [], max = MAX_POSTERES_MOSAICO) =>
  [...new Set(itens.map((i) => i?.poster).filter(Boolean))].slice(0, max)

/* as obras da voz, com o personagem: [{ poster, personagem }] */
export const obrasDaVoz = (voz, max = MAX_OBRAS_DA_VOZ) =>
  (voz?.obras || []).filter((o) => o?.poster).slice(0, max).map((o) => ({ poster: o.poster, personagem: String(o.personagem || o.titulo || '').trim() }))

/* as obras do estúdio, com o título no lugar do personagem: [{ poster, personagem }] */
export const obrasDoEstudio = (estudio, max = MAX_OBRAS_DA_VOZ) =>
  (estudio?.obras || []).filter((o) => o?.poster).slice(0, max).map((o) => ({ poster: o.poster, personagem: String(o.titulo || '').trim() }))

/*
 * {nome} vira o nome da voz (ou do estúdio); {titulo} e {n}, o título e quantas dublagens ele
 * tem; {titulos} e {vozes}, os números do estúdio ("1.200+"); {para}, o primeiro nome de quem
 * recebe o convite. Sem ele, o que sobra na frente (", seu convite chegou") sai, e a frase começa
 * com maiúscula. Número que falta leva junto o pedaço dele ("{titulos} títulos · {vozes} vozes"
 * sem vozes vira "1.200+ títulos").
 */
export function preencher(texto, voz, convite = null, obra = null, estudio = null) {
  const para = (String(convite?.para || '').trim().split(/\s+/)[0] || '').replace(/[^\p{L}'-]/gu, '')
  let base = String(texto || '')
  for (const campo of ['titulos', 'vozes']) {
    const valor = numeroDeDivulgacao(estudio?.[campo])
    base = valor ? base.replaceAll(`{${campo}}`, valor) : base.replace(new RegExp(`\\s*·?\\s*\\{${campo}\\}[^·]*`, 'g'), '')
  }
  const limpo = base
    .replaceAll('{nome}', voz?.nome || estudio?.nome || '')
    .replaceAll('{para}', para)
    .replaceAll('{titulo}', obra?.titulo || '')
    .replaceAll('{n}', obra?.versoes?.length ? String(obra.versoes.length) : '')
    .replace(/\s+/g, ' ').trim()
    .replace(/^[,·\s]+/, '').replace(/[·\s]+$/, '')
  return limpo.charAt(0).toLocaleUpperCase('pt-BR') + limpo.slice(1)
}

const CODIGO_CONVITE = /^MW-[A-Z0-9]{4}-[A-Z0-9]{4}$/
export const codigoValido = (codigo) => CODIGO_CONVITE.test(String(codigo || '').trim().toUpperCase())

/*
 * Tudo o que o desenho precisa:
 *   { modelo, formato, cor, titulo, texto, chamada, dominio, posteres, recursos, numeros, voz: { nome, foto, obras } }
 * null quando o modelo não tem com o que montar (sem números, sem voz).
 */
export function dadosDaDivulgacao({
  modelo = 'app', formato = 'feed', cor = CORES[0].cor, textos = {}, posteres = [], numeros = [], voz = null, convite = null, obra = null,
  canal = 'instagram', pagina = null, estudio = null,
} = {}) {
  const base = modeloPorId(modelo)
  const fmt = formatosDoModelo(modelo)[formato] ? formato : 'feed'
  const doEstudio = base.id === 'estudio' ? estudio : null
  const t = (campo) => preencher(textos[campo] ?? base[campo], base.id === 'voz' ? voz : null, convite, obra, doEstudio)
  const dados = {
    modelo: base.id,
    formato: fmt,
    tamanho: FORMATOS[fmt],
    cor,
    titulo: t('titulo'),
    // a informação embaixo do título, menor e na cor (o título fica só com o nome)
    subtitulo: t('subtitulo'),
    texto: t('texto'),
    chamada: t('chamada'),
    dominio: DOMINIO,
    posteres: posteresDoMosaico(posteres.map((p) => (typeof p === 'string' ? { poster: p } : p))),
    recursos: base.id === 'app' ? RECURSOS_DO_APP : [],
    numeros: base.id === 'numeros' ? numeros.slice(0, 3) : [],
    voz: base.id === 'voz' && voz?.nome ? { nome: voz.nome, foto: voz.foto || null, obras: obrasDaVoz(voz) } : null,
    // o estúdio: o logo no canto (no lugar da foto da voz) e os títulos na mesma grade dos personagens
    estudio: doEstudio?.nome ? { id: doEstudio.id || '', nome: doEstudio.nome, logo: doEstudio.logo || null, obras: obrasDoEstudio(doEstudio) } : null,
    obra: base.id === 'versoes' && obra?.versoes?.length >= 2
      ? { titulo: obra.titulo, ano: obra.ano || '', poster: obra.poster || null, versoes: obra.versoes.slice(0, MAX_VERSOES_CARTAO) }
      : null,
    // o QR leva ao link de entrada com o código (utils/listaEspera.js → linkDoConvite)
    convite: base.id === 'convite' && codigoValido(convite?.codigo) && convite?.link
      ? { codigo: convite.codigo.trim().toUpperCase(), link: convite.link, endereco: `${DOMINIO}/entrar` }
      : null,
    // "Peça seu convite": o QR abre a lista de espera
    lista: base.id === 'lista' ? { link: linkDaLista(canal), endereco: DOMINIO } : null,
    // no carrossel: { atual, total } (o "2/4 →" no canto)
    pagina: pagina?.total > 1 ? { atual: pagina.atual, total: pagina.total } : null,
  }
  if (!dados.titulo) return null
  if (base.id === 'numeros' && !dados.numeros.length) return null
  if (base.id === 'voz' && !dados.voz?.obras.length) return null
  if (base.id === 'estudio' && !dados.estudio?.obras.length) return null
  if (base.id === 'convite' && !dados.convite) return null
  if (base.id === 'versoes' && !dados.obra) return null
  return dados
}

/* o nome do arquivo baixado: must-watch-voz-guilherme-briggs-story.png */
export function nomeDoArquivo(dados) {
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const pagina = dados?.pagina ? ['carrossel', `${dados.pagina.atual}-de-${dados.pagina.total}`] : []
  return ['must-watch', ...pagina, dados?.modelo, dados?.voz ? slug(dados.voz.nome) : '', dados?.estudio ? slug(dados.estudio.nome) : '', dados?.obra ? slug(dados.obra.titulo) : '', dados?.convite ? slug(dados.convite.codigo) : '', dados?.formato].filter(Boolean).join('-')
}

/* ─── uma voz qualquer: os personagens para escolher ─── */

/*
 * As obras de um dublador (dubladores/{id}.obras, ou os destaques da semana) prontas para o
 * cartão: com pôster e personagem, sem repetir o mesmo papel. → [{ chave, titulo, poster, personagem, atorId }]
 */
export function obrasParaEscolher(entradas = []) {
  const vistos = new Set()
  const lista = []
  for (const e of entradas) {
    // "Mario Hugo / Additional Voices (voice)" → "Mario Hugo"; "Self", "Chorus" ficam de fora (utils/personagem.js)
    const personagem = personagemDeDestaque(e?.personagem)
    if (!e?.poster || !personagem || !e.chave) continue
    const chave = `${e.chave}|${personagem.toLocaleLowerCase('pt-BR')}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    lista.push({ chave: String(e.chave), titulo: String(e.titulo || ''), poster: e.poster, personagem, atorId: e.atorId ?? null })
  }
  // os que o público reconhece primeiro (o que volta em várias obras, nome único); no empate, a ordem que veio
  return ordenarPorDestaque(lista)
}

/* a escolha inicial: atores diferentes primeiro (mostra o alcance da voz), na ordem que veio */
export function escolhaInicialDeObras(lista = [], max = MAX_OBRAS_DA_VOZ) {
  const atores = new Set()
  const primeiro = []
  const depois = []
  for (const o of lista) {
    const a = o.atorId == null ? `sem:${o.chave}` : String(o.atorId)
    if (atores.has(a)) depois.push(o)
    else { atores.add(a); primeiro.push(o) }
  }
  return [...primeiro, ...depois].slice(0, max).map((o) => `${o.chave}|${o.personagem}`)
}
export const idDaObra = (o) => `${o.chave}|${o.personagem}`

/* ─── um estúdio: os títulos para escolher ─── */

/*
 * Os títulos do estúdio (o resumo da página dele: obras e dubladores com as chaves) prontos para o
 * cartão: só com pôster, os com mais vozes do estúdio primeiro (os grandes elencos, que o público
 * reconhece) e, no empate, os mais novos. → [{ chave, titulo, poster, ano, vozes }]
 */
export function titulosDoEstudio(obras = [], dubladores = []) {
  const vozes = new Map()
  for (const d of dubladores || []) for (const c of d?.obras || []) vozes.set(c, (vozes.get(c) || 0) + 1)
  return (obras || [])
    .filter((o) => o?.chave && o.poster && o.titulo)
    .map((o) => ({ chave: String(o.chave), titulo: String(o.titulo), poster: o.poster, ano: String(o.ano || '').slice(0, 4), vozes: vozes.get(o.chave) || 0 }))
    .sort((a, b) => b.vozes - a.vozes || b.ano.localeCompare(a.ano))
}

/* busca na lista de dubladores (nome sem acento, os que mais dublaram primeiro) */
export function buscarVozes(lista = [], texto = '', max = 6) {
  const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const termo = normal(texto).trim()
  if (termo.length < 2) return []
  return lista
    .filter((d) => normal(d.nome).includes(termo))
    .sort((a, b) => Number(normal(b.nome).startsWith(termo)) - Number(normal(a.nome).startsWith(termo)) || Number(b.obras || 0) - Number(a.obras || 0))
    .slice(0, max)
}

/* ─── as dublagens de um título ─── */

/*
 * Cada versão da ficha com o estúdio, o ano e as primeiras vozes do elenco nela.
 *   atores:  dublagens/{obra}.atores  ({ [atorId]: { lista: [dubladores] } })
 *   elenco:  o elenco do TMDB, na ordem dos créditos ([{ id, nome, personagem }])
 *   versoes: a ficha (dublagens/{obra}.ficha.versoes)
 * → [{ id, estudio, ano, linhas: [{ personagem, dublador, foto, fotoPersonagem }] }] (só versões com alguém;
 *   [] com menos de 2). foto: a do dublador; fotoPersonagem: a do ator no TMDB (o vídeo usa as duas)
 */
export function versoesDoCartao({ atores = {}, elenco = [], versoes = [], max = MAX_VERSOES_CARTAO, porVersao = VOZES_POR_VERSAO } = {}) {
  if (!Array.isArray(versoes) || versoes.length < 2) return []
  const grupos = gruposDoElenco(atores, elenco)
  const lista = versoes.map((v) => ({
    id: v.id,
    estudio: estudioDaVersao(v),
    ano: String(v.ano || '').trim(),
    linhas: elencoDaVersao(grupos, versoes, v.id).slice(0, porVersao).map((g) => linhaDoGrupo(g)).filter((l) => l.personagem && l.dublador),
  })).filter((v) => v.linhas.length)
  return lista.length >= 2 ? lista.slice(0, max) : []
}

/* o elenco do TMDB (na ordem dos créditos) só com quem tem voz brasileira: [{ ator, dubladores }] */
const gruposDoElenco = (atores = {}, elenco = []) => elenco
  .filter((a) => atores[a.id]?.lista?.length)
  .map((a) => ({ ator: a, dubladores: atores[a.id].lista }))

// "MGE Studios / (1ª-5ª Temporada)" → "MGE Studios"; dividida entre estúdios, os dois primeiros
const estudioDaVersao = (v) => estudioUnicoDaVersao(v.estudio)
  || String(v.estudio || '').split(/\s+\/\s+/).map(limparNomeEstudio).filter(Boolean).slice(0, 2).join(' / ')
  || 'Estúdio não informado'

/* uma linha "personagem → voz", com a foto do dublador e a do ator (o vídeo usa as duas) */
const linhaDoGrupo = (g, { limpar = false } = {}) => ({
  personagem: (limpar ? personagemDeDestaque(g.ator.personagem) : String(g.ator.personagem || '').trim()) || String(g.ator.nome || '').trim(),
  dublador: String(g.dubladores[0]?.nome || '').trim(),
  foto: g.dubladores[0]?.foto || null,
  fotoPersonagem: g.ator.foto || null,
  // para achar a foto final do dublador (a enviada ou a da wiki: services/fotosDasVozes.js)
  pessoaId: idDaPessoa(g.dubladores[0]),
})

export const MAX_VOZES_DO_ELENCO = 6

/*
 * O elenco de dublagem de um título (o vídeo "As vozes de um título"): um por dublagem da ficha
 * (cada um com quem dubla nela) ou, sem versões separadas, um só com a primeira voz de cada ator.
 * Personagem limpo ("Simba (voice)" → "Simba"). → [{ id, estudio, ano, linhas }] (só com alguém)
 */
export function elencosDoTitulo({ atores = {}, elenco = [], versoes = [], max = MAX_VOZES_DO_ELENCO } = {}) {
  const grupos = gruposDoElenco(atores, elenco)
  const linhas = (lista) => lista.map((g) => linhaDoGrupo(g, { limpar: true })).filter((l) => l.personagem && l.dublador).slice(0, max)
  const porVersao = (Array.isArray(versoes) ? versoes : []).map((v) => ({
    id: String(v.id),
    estudio: estudioDaVersao(v),
    ano: String(v.ano || '').trim(),
    linhas: linhas(elencoDaVersao(grupos, versoes, v.id)),
  })).filter((v) => v.linhas.length)
  if (porVersao.length) return porVersao
  const unica = linhas(grupos)
  return unica.length ? [{ id: 'unica', estudio: '', ano: '', linhas: unica }] : []
}


/* ─── carrossel ─── */

// a ordem dos slides é fixa (o post conta uma história: o app → o tamanho → a dublagem → a chamada)
export const SLIDES_CARROSSEL = ['app', 'numeros', 'voz', 'versoes', 'lista']
export const CARROSSEL_PADRAO = ['app', 'numeros', 'voz', 'lista']
// o Instagram aceita 4:5 e 1:1 no carrossel (o story não tem carrossel)
export const FORMATOS_CARROSSEL = ['feed', 'quadrado']

/*
 * Os slides escolhidos, na ordem do post e numerados. O que não tem com o que montar (sem voz
 * escolhida, sem números) fica de fora e volta em `pulados`, para a tela dizer o que falta.
 *   → { slides: [dados], pulados: [modelo] }
 */
export function slidesDoCarrossel({ escolhidos = CARROSSEL_PADRAO, formato = 'feed', cor = CORES[0].cor, posteres = [], numeros = [], voz = null, obra = null, canal = 'instagram' } = {}) {
  const fmt = FORMATOS_CARROSSEL.includes(formato) ? formato : 'feed'
  const ordem = SLIDES_CARROSSEL.filter((id) => escolhidos.includes(id))
  const montar = (modelo, pagina) => dadosDaDivulgacao({
    modelo, formato: fmt, cor, numeros, voz, obra, canal, pagina,
    // na voz, o mosaico é feito dos títulos dela; no resto, dos pôsteres em alta
    posteres: modelo === 'voz' ? (voz?.obras || []).map((o) => o.poster) : posteres,
  })
  const prontos = ordem.filter((id) => montar(id, null))
  const slides = prontos.map((id, i) => montar(id, { atual: i + 1, total: prontos.length }))
  return { slides, pulados: ordem.filter((id) => !prontos.includes(id)) }
}

/* a legenda sugerida do post (o que os slides mostram, a chamada e as hashtags) */
export function legendaDoCarrossel({ slides = [], numeros = [], voz = null, obra = null } = {}) {
  const tem = (id) => slides.some((s) => s.modelo === id)
  const partes = ['O Must Watch é o app de filmes e séries com a dublagem brasileira no centro: quem dublou cada personagem, onde assistir e aviso quando a sua voz favorita dublar algo novo.']
  if (tem('numeros') && numeros.length) partes.push(`Já são ${numeros.map((n) => `${n.valor} ${n.rotulo.toLocaleLowerCase('pt-BR')}`).join(', ')}.`)
  if (tem('voz') && voz?.nome) partes.push(`No carrossel, alguns personagens de ${voz.nome}.`)
  if (tem('versoes') && obra?.titulo) partes.push(`${obra.titulo} tem ${obra.versoes?.length || 'várias'} dublagens brasileiras: com qual você cresceu?`)
  partes.push(tem('lista') ? 'Estamos em beta fechado: peça seu convite pelo QR ou pelo link da bio.' : 'Estamos em beta fechado: peça seu convite pelo link da bio.')
  const tags = ['#dublagem', '#dublagembrasileira', '#dubladores', '#filmes', '#series', '#mustwatch']
  if (voz?.nome) tags.splice(3, 0, `#${voz.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toLowerCase()}`)
  return `${partes.join('\n\n')}\n\n${tags.join(' ')}`
}
