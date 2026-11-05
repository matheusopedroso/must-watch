/*
 * Importar do Letterboxd, na parte que é só REGRA. O Letterboxd exporta um ZIP com CSVs
 * (letterboxd.com → Settings → Data → Export your data); quatro interessam aqui:
 *   watched.csv    Date, Name, Year, Letterboxd URI              (todo filme marcado como visto)
 *   ratings.csv    Date, Name, Year, Letterboxd URI, Rating      (nota atual, 0.5 a 5)
 *   diary.csv      Date, Name, Year, Letterboxd URI, Rating, Rewatch, Tags, Watched Date
 *   watchlist.csv  Date, Name, Year, Letterboxd URI              (→ Quero ver; Date = quando entrou)
 * No diary a URI é da ENTRADA do diário, não do filme: por isso os vistos se juntam por nome + ano.
 * Quem lê o arquivo e procura no TMDB é composables/useImportarLetterboxd.js.
 * Testes em tests/letterboxd.test.mjs.
 */
import { entradaDe } from '@/utils/midia'
import { lerCsv } from '@/utils/csv'
import { semAcentoMinusculo } from '@/utils/texto'

export const ORIGEM_LETTERBOXD = 'letterboxd'

/* ─── os arquivos ──────────────────────────────────────────────────────────── */

const CSVS = ['watched.csv', 'ratings.csv', 'diary.csv', 'watchlist.csv']
// pastas do export que repetem nomes de arquivo com outro conteúdo (apagados, curtidos…)
const PASTAS_FORA = /(^|\/)(deleted|orphaned|likes|lists|reviews)\//i

/* o arquivo do ZIP interessa? (aceita o ZIP com uma pasta raiz, como alguns descompactadores refazem) */
export function csvQueInteressa(caminho) {
  const nome = String(caminho).split('/').pop().toLowerCase()
  return CSVS.includes(nome) && !PASTAS_FORA.test(caminho)
}

/*
 * de qual tipo é um CSV solto (quem envia só um arquivo), pelo cabeçalho. A watchlist tem o
 * mesmo cabeçalho do watched: só é reconhecida pelo nome do arquivo.
 */
export function tipoDoCsv(linhas) {
  const campos = Object.keys(linhas[0] || {})
  if (campos.includes('Watched Date')) return 'diary'
  if (campos.includes('Rating')) return 'ratings'
  if (campos.includes('Name')) return 'watched'
  return null
}

/* ─── juntar ───────────────────────────────────────────────────────────────── */

/* "2023-07-14" → meio-dia local (meia-noite viraria o dia anterior em outro fuso) */
export function dataDoLetterboxd(texto) {
  const [a, m, d] = String(texto || '').split('-').map(Number)
  if (!a || !m || !d) return null
  return new Date(a, m - 1, d, 12).getTime()
}

/* nota do Letterboxd (0.5 a 5, meias estrelas) → estrelas inteiras do app (1 a 5); sem nota: null */
export function notaParaEstrelas(rating) {
  const n = Number(String(rating ?? '').replace(',', '.'))
  if (!n || n <= 0) return null
  return Math.min(5, Math.max(1, Math.round(n)))
}

export const normalizarTitulo = (t) => semAcentoMinusculo(t)
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()

const chaveDoFilme = (linha) => `${normalizarTitulo(linha.Name)}|${String(linha.Year || '').trim()}`

/*
 * Um filme por título + ano: { nome, ano, nota, quando, vezes }.
 *   quando: o dia mais recente em que assistiu (diary), senão o dia em que marcou como visto
 *   vezes:  todos os dias do diário, sem repetir, do mais velho ao mais novo (as revisões:
 *           utils/revisoes.js; só vão para o histórico a partir de 2)
 *   nota:   a de ratings (a atual); senão a do diário mais recente que tiver nota
 */
export function filmesDoLetterboxd({ watched = [], ratings = [], diary = [] } = {}) {
  const filmes = new Map()
  const filme = (linha) => {
    const chave = chaveDoFilme(linha)
    if (!filmes.has(chave)) {
      filmes.set(chave, { nome: String(linha.Name).trim(), ano: Number(linha.Year) || null, nota: null, quando: null, notaDoDiario: null, viuEm: null, dias: new Set() })
    }
    return filmes.get(chave)
  }
  const valida = (linha) => String(linha?.Name || '').trim()

  for (const linha of watched.filter(valida)) {
    const f = filme(linha)
    f.quando = Math.max(f.quando || 0, dataDoLetterboxd(linha.Date) || 0) || null
  }
  for (const linha of diary.filter(valida)) {
    const f = filme(linha)
    const dia = dataDoLetterboxd(linha['Watched Date']) || dataDoLetterboxd(linha.Date)
    if (dia) f.dias.add(dia)
    if (dia && dia >= (f.viuEm || 0)) {
      f.viuEm = dia
      if (notaParaEstrelas(linha.Rating)) f.notaDoDiario = notaParaEstrelas(linha.Rating)
    }
  }
  for (const linha of ratings.filter(valida)) filme(linha).nota = notaParaEstrelas(linha.Rating)

  return [...filmes.values()].map(({ notaDoDiario, viuEm, dias, ...f }) => ({
    ...f,
    nota: f.nota ?? notaDoDiario,
    quando: viuEm || f.quando,
    vezes: [...dias].sort((a, b) => a - b),
  }))
}

/* os CSVs (Map nome → texto, do ZIP ou soltos) → as linhas de cada tipo */
export function separarCsvs(textos) {
  const porTipo = { watched: [], ratings: [], diary: [], watchlist: [] }
  for (const [nome, texto] of textos) {
    const linhas = lerCsv(texto)
    const arquivo = String(nome).split('/').pop().toLowerCase()
    // pelo nome (do ZIP); arquivo renomeado ou solto: pelo cabeçalho
    const tipo = CSVS.includes(arquivo) ? arquivo.replace('.csv', '') : tipoDoCsv(linhas)
    if (tipo) porTipo[tipo].push(...linhas)
  }
  return porTipo
}

/* os CSVs → os filmes vistos */
export const filmesDosCsvs = (textos) => filmesDoLetterboxd(separarCsvs(textos))

/*
 * A watchlist → { nome, ano, adicionado }, um por filme, do que entrou por último para o
 * primeiro. Fica de fora o que também está entre os vistos (`vistos`: os de filmesDoLetterboxd).
 */
export function watchlistDoLetterboxd(linhas = [], vistos = []) {
  const jaVistos = new Set(vistos.map((f) => chaveDoFilme({ Name: f.nome, Year: f.ano ?? '' })))
  const filmes = new Map()
  for (const linha of linhas) {
    const nome = String(linha?.Name || '').trim()
    const chave = chaveDoFilme(linha)
    if (!nome || jaVistos.has(chave) || filmes.has(chave)) continue
    filmes.set(chave, { nome, ano: Number(linha.Year) || null, adicionado: dataDoLetterboxd(linha.Date) })
  }
  return [...filmes.values()].sort((a, b) => (b.adicionado || 0) - (a.adicionado || 0))
}

/* ─── achar no TMDB ────────────────────────────────────────────────────────── */

/*
 * O filme certo entre os resultados do TMDB (já normalizados: titulo, tituloOriginal, ano).
 *   comAno: busca filtrada pelo ano do Letterboxd — o título igual ganha; senão o primeiro
 *           (o Letterboxd usa o nome em inglês: "Parasite" acha "Parasita"/"기생충" pelo TMDB)
 *   semAno: só quando a de cima veio vazia — aceita só título igual com ano a 1 de distância
 *           (data de estreia em festival vs. lançamento)
 */
export function escolherFilme(comAno, semAno, nome, ano) {
  const alvo = normalizarTitulo(nome)
  const mesmoNome = (m) => [m.titulo, m.tituloOriginal].some((t) => normalizarTitulo(t) === alvo)
  if (comAno?.length) return comAno.find(mesmoNome) || comAno[0]
  return (semAno || []).find((m) => mesmoNome(m) && (!ano || !m.ano || Math.abs(Number(m.ano) - ano) <= 1)) || null
}

/* ─── virar histórico ──────────────────────────────────────────────────────── */

/*
 * O item do histórico de um filme novo — no mesmo formato do Trakt: "já tinha visto", com a
 * data em ultimaAssistidaEm (nunca a de hoje: subiria para o topo sem motivo).
 */
const revistoNoDiario = (filme) => (filme?.vezes?.length >= 2 ? filme.vezes : null)

export function itemImportado(filme, midia, agora = Date.now()) {
  const vezes = revistoNoDiario(filme)
  return {
    ...entradaDe(midia),
    ...(vezes && { reproducoesLetterboxd: vezes }),
    visto: 'antes',
    quando: null,
    notaUsuario: filme.nota,
    origem: ORIGEM_LETTERBOXD,
    ultimaAssistidaEm: filme.quando || null,
    adicionado: filme.quando || agora,
    atualizadoEm: agora,
  }
}

/*
 * Filme que já está no histórico: só completa o que falta (a nota; a data de quem não tem
 * nenhuma; as vezes do diário, se ele foi revisto lá). Nada a completar → null. A nota dada no
 * app nunca é trocada.
 */
export function completarExistente(existente, filme, agora = Date.now()) {
  const nota = existente.notaUsuario == null && filme.nota ? filme.nota : null
  const data = !existente.ultimaAssistidaEm && !existente.quando && filme.quando ? filme.quando : null
  const antes = existente.reproducoesLetterboxd || []
  const vezes = revistoNoDiario(filme)?.some((d) => !antes.includes(d)) ? [...new Set([...antes, ...filme.vezes])].sort((a, b) => a - b) : null
  if (!nota && !data && !vezes) return null
  return {
    ...existente,
    ...(nota && { notaUsuario: nota }),
    ...(data && { ultimaAssistidaEm: data }),
    ...(vezes && { reproducoesLetterboxd: vezes }),
    atualizadoEm: agora,
  }
}

/* ─── Quero ver ────────────────────────────────────────────────────────────── */

/* o Quero ver é UM documento no Firestore (até 1 MB): a importação para neste total */
export const MAX_QUERO_VER = 1500

/* a entrada do Quero ver, com a data em que entrou na watchlist do Letterboxd */
export const entradaQueroVer = (filme, midia, agora = Date.now()) => ({ ...entradaDe(midia), adicionado: filme.adicionado || agora })
