/*
 * "O que ver" (views/OQueVerView.vue): para quem quer assistir algo, não tem um nome em mente e
 * nem indicação de ninguém. A tela abre com perguntas (filme ou série, gênero, época,
 * classificação indicativa) e monta seções com sugestões:
 *   - Do seu Quero ver   o que você já guardou e combina com as respostas (nenhuma consulta)
 *   - Indicações         bem avaliados e conhecidos com esses filtros (discover do TMDB)
 *   - Porque você viu X  recomendações do TMDB para o último que você viu
 *   - Parecidos com Y    títulos parecidos com o que você deu a maior nota
 * Aqui só as REGRAS (respostas, filtros, sementes, o que serve); quem consulta é
 * composables/useOQueVer.js. Testes em tests/o-que-ver.test.mjs.
 */
import { CATALOGO_GENEROS, filtrosDeGenero, generoPara } from '@/utils/generos'

const ANO = new Date().getFullYear()

export const PERGUNTAS = [
  {
    id: 'tipo',
    titulo: 'Filme ou série?',
    opcoes: [
      { id: 'filme', rotulo: 'Filme' },
      { id: 'serie', rotulo: 'Série' },
      { id: 'tanto', rotulo: 'Tanto faz' },
    ],
  },
  {
    id: 'generos',
    titulo: 'De qual gênero?',
    multipla: true, // nenhum marcado = qualquer um
    opcoes: CATALOGO_GENEROS.map((g) => ({ id: g.id, rotulo: g.nome })),
  },
  {
    id: 'epoca',
    titulo: 'De que época?',
    opcoes: [
      { id: 'recentes', rotulo: 'Recentes', de: ANO - 2, ate: null },
      { id: '2010', rotulo: 'Anos 2010', de: 2010, ate: 2019 },
      { id: '2000', rotulo: 'Anos 2000', de: 2000, ate: 2009 },
      { id: '1990', rotulo: 'Anos 90', de: 1990, ate: 1999 },
      { id: 'antigos', rotulo: 'Antes de 1990', de: null, ate: 1989 },
      { id: 'qualquer', rotulo: 'Qualquer' },
    ],
  },
  {
    id: 'idade',
    titulo: 'Classificação indicativa',
    opcoes: [
      { id: 'livre', rotulo: 'Livre', max: 0 },
      { id: '10', rotulo: 'Até 10 anos', max: 10 },
      { id: '12', rotulo: 'Até 12 anos', max: 12 },
      { id: '14', rotulo: 'Até 14 anos', max: 14 },
      { id: '16', rotulo: 'Até 16 anos', max: 16 },
      { id: 'qualquer', rotulo: 'Qualquer' },
    ],
  },
]

export const RESPOSTAS_PADRAO = { tipo: 'tanto', generos: [], epoca: 'qualquer', idade: 'qualquer' }

const opcao = (pergunta, id) => PERGUNTAS.find((p) => p.id === pergunta)?.opcoes.find((o) => o.id === id) || null

/* o que veio guardado (ou de uma versão antiga) → respostas válidas */
export function respostasValidas(r = {}) {
  const valida = (p, id) => (opcao(p, id) ? id : RESPOSTAS_PADRAO[p])
  const generos = [...new Set((Array.isArray(r?.generos) ? r.generos : []).map(Number))].filter((id) => opcao('generos', id))
  return {
    tipo: valida('tipo', r?.tipo),
    generos,
    epoca: valida('epoca', r?.epoca),
    idade: valida('idade', r?.idade),
  }
}

export const tiposDasRespostas = (r) => (r.tipo === 'tanto' ? ['filme', 'serie'] : [r.tipo])
export const idadeMaxima = (r) => opcao('idade', r.idade)?.max ?? null // null = qualquer
const faixaDeAnos = (r) => {
  const e = opcao('epoca', r.epoca)
  return { de: e?.de ?? null, ate: e?.ate ?? null }
}

/* "Filme · Comédia, Drama · Anos 90 · Até 12 anos" — o resumo no topo da tela */
export function resumoDasRespostas(r) {
  const partes = []
  if (r.tipo !== 'tanto') partes.push(opcao('tipo', r.tipo).rotulo)
  if (r.generos.length) partes.push(r.generos.map((id) => opcao('generos', id)?.rotulo).filter(Boolean).join(', '))
  if (r.epoca !== 'qualquer') partes.push(opcao('epoca', r.epoca).rotulo)
  if (r.idade !== 'qualquer') partes.push(opcao('idade', r.idade).rotulo)
  return partes.join(' · ') || 'Qualquer coisa boa'
}

/* ─── Indicações: os parâmetros do discover ─────────────────────────────────── */

/*
 * Conhecidos e bem avaliados: populares entre os que têm nota 6,5+ com votos suficientes.
 * Classificação: no filme, a brasileira direto no TMDB (certification.lte); na série o TMDB não
 * filtra — quem confere é o useOQueVer (titulosNaIdade), como nas outras seções.
 */
export function parametrosIndicacoes(r, tipo) {
  return consultasIndicacoes(r, tipo)[0]
}

/*
 * As consultas do discover para as Indicações: uma só, ou duas na série quando os gêneros marcados
 * misturam gênero e palavra-chave (Terror + Comédia: utils/generos.js → filtrosDeGenero).
 */
export function consultasIndicacoes(r, tipo) {
  const base = parametrosBase(r, tipo)
  const filtros = filtrosDeGenero(tipo, r.generos)
  return filtros.length ? filtros.map((f) => ({ ...base, ...f })) : [base]
}

function parametrosBase(r, tipo) {
  const serie = tipo === 'serie'
  const campo = serie ? 'first_air_date' : 'primary_release_date'
  const { de, ate } = faixaDeAnos(r)
  const max = idadeMaxima(r)
  return {
    sort_by: 'popularity.desc',
    'vote_average.gte': 6.5,
    'vote_count.gte': serie ? 100 : 300,
    ...(de && { [`${campo}.gte`]: `${de}-01-01` }),
    ...(ate && { [`${campo}.lte`]: `${ate}-12-31` }),
    ...(!serie && max !== null && { certification_country: 'BR', 'certification.lte': max === 0 ? 'L' : String(max) }),
    ...(serie && { without_genres: '10763|10764|10766|10767' }), // sem jornal, reality, novela e talk show
  }
}

/* ─── o que serve ──────────────────────────────────────────────────────────── */

/*
 * Um título (normalizado: tipo, ano, generoIds) combina com as respostas? Para as recomendações,
 * que o TMDB não deixa filtrar: tipo, época e gênero (qualquer um dos marcados).
 */
export function combina(midia, r) {
  if (!midia?.chave) return false
  if (!tiposDasRespostas(r).includes(midia.tipo)) return false
  const { de, ate } = faixaDeAnos(r)
  const ano = Number(midia.ano) || null
  if ((de || ate) && !ano) return false
  if (de && ano < de) return false
  if (ate && ano > ate) return false
  if (r.generos.length) {
    // na série, Terror/Suspense/Romance/Música são palavra-chave (não vêm no título): sem um gênero
    // de verdade marcado junto, a recomendação não tem como provar que é do gênero — fica de fora
    const aceitos = new Set(r.generos.map((g) => generoPara(midia.tipo, g)).filter(Boolean))
    if (!(midia.generoIds || []).some((g) => aceitos.has(Number(g)))) return false
  }
  return true
}


/* do Quero ver (só ano e o primeiro gênero, em texto): tipo, época e gênero pelo nome */
export function combinaQueroVer(item, r) {
  if (!item?.chave || !tiposDasRespostas(r).includes(item.tipo)) return false
  const { de, ate } = faixaDeAnos(r)
  const ano = Number(item.ano) || null
  if ((de || ate) && (!ano || (de && ano < de) || (ate && ano > ate))) return false
  if (r.generos.length) {
    const nomes = r.generos.map((id) => opcao('generos', id)?.rotulo.toLowerCase())
    const genero = String(item.genero || '').toLowerCase()
    if (!genero || !nomes.some((n) => genero.includes(n) || n.includes(genero))) return false
  }
  return true
}

/*
 * A idade de uma classificação (a do Brasil ou, sem ela, a americana) → número (0 = livre), ou
 * null se não der para saber. Com filtro de idade, título sem classificação conhecida fica de fora.
 */
const IDADE_DO_CODIGO = {
  L: 0, AL: 0, 10: 10, 12: 12, 14: 14, 16: 16, 18: 18,
  G: 0, PG: 10, 'PG-13': 12, R: 16, 'NC-17': 18,
  'TV-Y': 0, 'TV-Y7': 0, 'TV-G': 0, 'TV-PG': 10, 'TV-14': 14, 'TV-MA': 18,
}
export const idadeDoCodigo = (codigo) => (codigo in IDADE_DO_CODIGO ? IDADE_DO_CODIGO[codigo] : null)
export function cabeNaIdade(codigo, max) {
  if (max === null || max === undefined) return true
  const idade = idadeDoCodigo(String(codigo ?? '').trim().toUpperCase())
  return idade !== null && idade <= max
}

/* ─── as sementes: de qual título vêm "Porque você viu" e "Parecidos com" ──── */

/*
 * Do histórico (do mais recente ao mais antigo, como a loja guarda), do tipo pedido:
 *   porque:   o último que você viu (com nota, só se gostou: 3 estrelas ou mais)
 *   parecido: o de maior nota (4 ou 5), que não seja o de cima; sem nota alta, o segundo mais recente
 */
export function sementes(historico = [], r) {
  // a semente também precisa combinar com as respostas (tipo, época e gênero): "Terror · Anos 90"
  // não vira "Parecidos com O Cristal Encantado (2019)"
  const candidatos = historico.filter((i) => i?.id && combinaQueroVer(i, r) && (i.notaUsuario == null || i.notaUsuario >= 3))
  const porque = candidatos[0] || null
  const resto = candidatos.filter((i) => i.chave !== porque?.chave)
  const melhor = [...resto].filter((i) => i.notaUsuario >= 4).sort((a, b) => b.notaUsuario - a.notaUsuario)[0]
  return { porque, parecido: melhor || resto[0] || null }
}

/* a lista que vai para a tela: sem repetir entre as seções, sem os já vistos e os escondidos */
export function limpar(lista, { vistos = new Set(), ja = new Set(), max = 20 } = {}) {
  const saida = []
  for (const m of lista || []) {
    if (!m?.chave || vistos.has(m.chave) || ja.has(m.chave) || !m.poster) continue
    ja.add(m.chave)
    saida.push(m)
    if (saida.length >= max) break
  }
  return saida
}
