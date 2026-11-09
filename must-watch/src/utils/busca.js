/*
 * A tela de Busca (BuscaView), na parte que é só REGRA: os filtros, o que cada filtro mostra,
 * o subtítulo, o "nada encontrado", juntar páginas, a ordem das seções e os cartões de pessoa.
 * Quem consulta é composables/useBusca.js. Testes em tests/busca.test.mjs.
 *
 * As contagens usadas aqui têm as mesmas chaves dos filtros:
 *   { filme, serie, dublador, ator, diretor, termo }   (filme e serie: já filtrados)
 */
import { plural } from '@/utils/midia'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { paraComparar } from '@/utils/texto'

export const FILTROS_BUSCA = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
  { id: 'diretor', rotulo: 'Diretores' },
  { id: 'ator', rotulo: 'Atores' },
  { id: 'personagem', rotulo: 'Personagens' },
  { id: 'dublador', rotulo: 'Dubladores' },
  { id: 'termo', rotulo: 'Termos' },
]

const MIDIAS = ['filme', 'serie']

/* ─── o que cada filtro mostra ─────────────────────────────────────────────── */

/* o grupo aparece com este filtro? ("Tudo" mostra todos) */
export const mostraGrupo = (filtro, grupo) => filtro === 'todos' || filtro === grupo

/* "Carregar mais" e o aviso de "sem filmes ou séries" só valem para Tudo, Filmes e Séries */
export const mostraMidias = (filtro) => filtro === 'todos' || MIDIAS.includes(filtro)

/* Filmes/Séries filtram também as listas mistas (em alta, títulos de um termo) */
export function filtrarMidias(lista, filtro) {
  return MIDIAS.includes(filtro) ? (lista || []).filter((m) => m.tipo === filtro) : (lista || [])
}

/* ─── textos ───────────────────────────────────────────────────────────────── */

const ROTULOS = [
  ['filme', 'filme', 'filmes'],
  ['serie', 'série', 'séries'],
  ['personagem', 'personagem', 'personagens'],
  ['dublador', 'dublador', 'dubladores'],
  ['ator', 'ator', 'atores'],
  ['diretor', 'diretor', 'diretores'],
  ['termo', 'termo', 'termos'],
]

/* "3 filmes · 1 série · 2 atores" — ou o que a tela está fazendo */
export function subtituloDaBusca(estado, contagens = {}) {
  if (estado === 'buscando') return 'buscando…'
  if (estado !== 'pronto') return 'filmes, séries, personagens, dubladores, atores, diretores ou termos'
  return ROTULOS
    .filter(([id]) => contagens[id])
    .map(([id, um, varios]) => plural(contagens[id], um, varios))
    .join(' · ') || 'nenhum resultado'
}

/* busca pronta sem nada no filtro escolhido (em "Tudo": sem nada em grupo nenhum) */
export function nadaEncontrado(estado, filtro, contagens = {}) {
  if (estado !== 'pronto') return false
  if (filtro === 'todos') return ROTULOS.every(([id]) => !contagens[id])
  return !contagens[filtro]
}

/* ─── resultados ───────────────────────────────────────────────────────────── */

export const separarMidias = (midias = []) => ({
  filmes: midias.filter((m) => m.tipo === 'filme'),
  series: midias.filter((m) => m.tipo === 'serie'),
})

/* acrescenta a página seguinte sem repetir (o TMDB às vezes devolve o mesmo título em duas páginas) */
export function juntarPagina({ filmes = [], series = [] }, midias = []) {
  const novos = (lista, tipo) => {
    const ja = new Set(lista.map((m) => m.chave))
    return midias.filter((m) => m.tipo === tipo && !ja.has(m.chave))
  }
  return { filmes: [...filmes, ...novos(filmes, 'filme')], series: [...series, ...novos(series, 'serie')] }
}

/* gêneros (lista fixa, sem consulta) primeiro; depois as palavras-chave do TMDB */
/*
 * A ordem das seções: filmes e séries no topo, as pessoas (personagens, dubladores, atores,
 * diretores) logo depois. A exceção é quando a busca é o nome de alguém e de nenhum título
 * ("Wendel Bezerra", "Goku"): aí as pessoas sobem. "Bate" = o nome igual ao digitado, ou começando
 * por ele quando há mais de uma palavra ("wendel bez" → Wendel Bezerra); sem acento e sem caixa.
 *   pessoasPrimeiro('wendel bezerra', { pessoas: ['Wendel Bezerra'], titulos: ['Wendel'] }) → true
 */
export function pessoasPrimeiro(texto, { pessoas = [], titulos = [] } = {}) {
  const busca = paraComparar(texto)
  if (busca.length < 3) return false
  const bate = (nome) => {
    const n = paraComparar(nome)
    return n === busca || (busca.includes(' ') && n.startsWith(busca))
  }
  return pessoas.some(bate) && !titulos.some(bate)
}

export const termosDaBusca = (generos = [], palavras = []) => [...generos, ...palavras.map((k) => ({ ...k, tipo: 'keyword' }))]

export const mesmoTermo = (a, b) => Boolean(a && b) && a.tipo === b.tipo && a.id === b.id

/* ─── cartões de pessoa: { chave, foto, emoji, nome, detalhe, destino } ────── */

/* dublador: abre direto na aba dos atores que ele dublou */
export const cartaoDublador = (d, foto = d.foto) => ({
  chave: `dub-${d.id}`,
  foto: foto || null,
  icone: 'microfone',
  nome: d.nome,
  detalhe: [plural(d.obras || 0, 'título dublado', 'títulos dublados'), d.estudio].filter(Boolean).join(' · '),
  // a página do dublador (o começo dela, não a lista de dublados); sem id: o cartão não abre (em vez de quebrar)
  destino: rotaPessoa(d.id),
})

/* ator do TMDB ou pessoa só do app (id local) */
export function cartaoAtor(a) {
  const pessoaId = a.local || a.id
  return {
    chave: a.local || `tmdb-${a.id}`,
    foto: a.foto || null,
    icone: 'pessoa',
    nome: a.nome,
    detalhe: a.local ? 'Pessoa do app' : (a.conhecidaPor || []).join(' · '),
    destino: pessoaId ? { name: 'ator', params: { id: String(pessoaId) } } : null,
  }
}

/* diretor abre a tela dele (trabalhos, biografia…), como o ator abre a de ator */
export const cartaoDiretor = (d) => ({
  chave: d.id,
  foto: d.foto || null,
  icone: 'tela',
  nome: d.nome,
  detalhe: (d.conhecidaPor || []).join(' · '),
  destino: d.id ? `/diretor/${d.id}` : null,
})
