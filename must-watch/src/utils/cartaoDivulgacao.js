/*
 * Cartões de divulgação do Must Watch (Admin → Divulgação): imagens prontas para postar sobre
 * o app, no mesmo visual dos cartões de título e de dublador. O desenho fica em
 * services/cartaoDivulgacao.js; aqui, só o que entra (testável sem canvas).
 *
 * Três modelos, cada um com textos que dá para editar antes de gerar:
 *   app      o que é o Must Watch, com pôsteres em alta e três recursos
 *   numeros  o tamanho da base (títulos com dublagem, dubladores, estúdios)
 *   voz      uma voz da semana (indices/dublagemDestaques) com os títulos e personagens dela
 * Formatos: feed (4:5), story (9:16) e quadrado (1:1).
 * Testes em tests/cartao-divulgacao.test.mjs.
 */
import { DOMINIO } from '@/utils/dominio'

export const FORMATOS = {
  feed: { rotulo: 'Feed (4:5)', largura: 1080, altura: 1350 },
  story: { rotulo: 'Story (9:16)', largura: 1080, altura: 1920 },
  quadrado: { rotulo: 'Quadrado (1:1)', largura: 1080, altura: 1080 },
}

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
    texto: 'Descubra filmes e séries e saiba quem deu voz a cada personagem.',
    chamada: 'Beta fechado · peça seu convite',
  },
  {
    id: 'numeros',
    rotulo: 'Números',
    titulo: 'Quem dublou o que você assiste',
    texto: 'Uma base que cresce toda semana, título a título.',
    chamada: 'Descubra no Must Watch',
  },
  {
    id: 'voz',
    rotulo: 'Voz da semana',
    titulo: 'Com a voz de {nome}',
    texto: 'Alguns dos personagens que ganharam essa voz no Brasil.',
    chamada: 'Veja todos no Must Watch',
  },
]
export const modeloPorId = (id) => MODELOS.find((m) => m.id === id) || MODELOS[0]

export const MAX_POSTERES_MOSAICO = 20
export const MAX_OBRAS_DA_VOZ = 6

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

/* {nome} no texto vira o nome da voz */
export const preencher = (texto, voz) => String(texto || '').replaceAll('{nome}', voz?.nome || '').replace(/\s+/g, ' ').trim()

/*
 * Tudo o que o desenho precisa:
 *   { modelo, formato, cor, titulo, texto, chamada, dominio, posteres, recursos, numeros, voz: { nome, foto, obras } }
 * null quando o modelo não tem com o que montar (sem números, sem voz).
 */
export function dadosDaDivulgacao({
  modelo = 'app', formato = 'feed', cor = CORES[0].cor, textos = {}, posteres = [], numeros = [], voz = null,
} = {}) {
  const base = modeloPorId(modelo)
  const fmt = FORMATOS[formato] ? formato : 'feed'
  const t = (campo) => preencher(textos[campo] ?? base[campo], voz)
  const dados = {
    modelo: base.id,
    formato: fmt,
    tamanho: FORMATOS[fmt],
    cor,
    titulo: t('titulo'),
    texto: t('texto'),
    chamada: t('chamada'),
    dominio: DOMINIO,
    posteres: posteresDoMosaico(posteres.map((p) => (typeof p === 'string' ? { poster: p } : p))),
    recursos: base.id === 'app' ? RECURSOS_DO_APP : [],
    numeros: base.id === 'numeros' ? numeros.slice(0, 3) : [],
    voz: base.id === 'voz' && voz?.nome ? { nome: voz.nome, foto: voz.foto || null, obras: obrasDaVoz(voz) } : null,
  }
  if (!dados.titulo) return null
  if (base.id === 'numeros' && !dados.numeros.length) return null
  if (base.id === 'voz' && !dados.voz?.obras.length) return null
  return dados
}

/* o nome do arquivo baixado: must-watch-voz-guilherme-briggs-story.png */
export function nomeDoArquivo(dados) {
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return ['must-watch', dados?.modelo, dados?.voz ? slug(dados.voz.nome) : '', dados?.formato].filter(Boolean).join('-')
}
