/*
 * Importar do Letterboxd, na parte que é só REGRA. O Letterboxd exporta um ZIP com CSVs
 * (letterboxd.com → Settings → Data → Export your data); três interessam aqui:
 *   watched.csv   Date, Name, Year, Letterboxd URI              (todo filme marcado como visto)
 *   ratings.csv   Date, Name, Year, Letterboxd URI, Rating      (nota atual, 0.5 a 5)
 *   diary.csv     Date, Name, Year, Letterboxd URI, Rating, Rewatch, Tags, Watched Date
 * No diary a URI é da ENTRADA do diário, não do filme: por isso os três se juntam por nome + ano.
 * Quem lê o arquivo e procura no TMDB é composables/useImportarLetterboxd.js.
 * Testes em tests/letterboxd.test.mjs.
 */
import { entradaDe } from '@/utils/midia'
import { lerCsv } from '@/utils/csv'

export const ORIGEM_LETTERBOXD = 'letterboxd'

/* ─── os arquivos ──────────────────────────────────────────────────────────── */

const CSVS = ['watched.csv', 'ratings.csv', 'diary.csv']
// pastas do export que repetem nomes de arquivo com outro conteúdo (apagados, curtidos…)
const PASTAS_FORA = /(^|\/)(deleted|orphaned|likes|lists|reviews)\//i

/* o arquivo do ZIP interessa? (aceita o ZIP com uma pasta raiz, como alguns descompactadores refazem) */
export function csvQueInteressa(caminho) {
  const nome = String(caminho).split('/').pop().toLowerCase()
  return CSVS.includes(nome) && !PASTAS_FORA.test(caminho)
}

/* de qual tipo é um CSV solto (quem envia só um arquivo), pelo cabeçalho */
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

export const normalizarTitulo = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()

const chaveDoFilme = (linha) => `${normalizarTitulo(linha.Name)}|${String(linha.Year || '').trim()}`

/*
 * Um filme por título + ano: { nome, ano, nota, quando }.
 *   quando: o dia mais recente em que assistiu (diary), senão o dia em que marcou como visto
 *   nota:   a de ratings (a atual); senão a do diário mais recente que tiver nota
 */
export function filmesDoLetterboxd({ watched = [], ratings = [], diary = [] } = {}) {
  const filmes = new Map()
  const filme = (linha) => {
    const chave = chaveDoFilme(linha)
    if (!filmes.has(chave)) {
      filmes.set(chave, { nome: String(linha.Name).trim(), ano: Number(linha.Year) || null, nota: null, quando: null, notaDoDiario: null, viuEm: null })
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
    if (dia && dia >= (f.viuEm || 0)) {
      f.viuEm = dia
      if (notaParaEstrelas(linha.Rating)) f.notaDoDiario = notaParaEstrelas(linha.Rating)
    }
  }
  for (const linha of ratings.filter(valida)) filme(linha).nota = notaParaEstrelas(linha.Rating)

  return [...filmes.values()].map(({ notaDoDiario, viuEm, ...f }) => ({
    ...f,
    nota: f.nota ?? notaDoDiario,
    quando: viuEm || f.quando,
  }))
}

/* os CSVs (texto) → filmes; aceita o mapa do ZIP ou um CSV solto */
export function filmesDosCsvs(textos) {
  const porTipo = { watched: [], ratings: [], diary: [] }
  for (const [nome, texto] of textos) {
    const linhas = lerCsv(texto)
    const arquivo = String(nome).split('/').pop().toLowerCase()
    // pelo nome (do ZIP); arquivo renomeado ou solto: pelo cabeçalho
    const tipo = CSVS.includes(arquivo) ? arquivo.replace('.csv', '') : tipoDoCsv(linhas)
    if (tipo) porTipo[tipo].push(...linhas)
  }
  return filmesDoLetterboxd(porTipo)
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
export function itemImportado(filme, midia, agora = Date.now()) {
  return {
    ...entradaDe(midia),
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
 * nenhuma). Nada a completar → null. A nota dada no app nunca é trocada.
 */
export function completarExistente(existente, filme, agora = Date.now()) {
  const nota = existente.notaUsuario == null && filme.nota ? filme.nota : null
  const data = !existente.ultimaAssistidaEm && !existente.quando && filme.quando ? filme.quando : null
  if (!nota && !data) return null
  return {
    ...existente,
    ...(nota && { notaUsuario: nota }),
    ...(data && { ultimaAssistidaEm: data }),
    atualizadoEm: agora,
  }
}
