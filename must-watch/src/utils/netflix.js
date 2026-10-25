/*
 * Importar o histórico da Netflix, na parte que é só REGRA. A Netflix exporta um CSV por perfil
 * (netflix.com/account → Perfis → "O que foi assistido" → "Baixar todos"), com duas colunas:
 *   Title  "Cobra Kai: Temporada 6: Cobras a bordo" · "Flashdance" · "Adolescência: Minissérie: Episódio 1"
 *   Date   "8/11/26" (mês/dia/ano, mesmo com a conta em português; em outros países pode vir dia/mês)
 * O título junta série, temporada e episódio com ": ", e o NOME do episódio (não o número) —
 * por isso os episódios casam pelo nome com o TMDB (composables/useImportarNetflix.js).
 * Formatos vistos num histórico real (tests/netflix.test.mjs):
 *   Série: Temporada N: Nome          Série: Minissérie: Nome         Série: Parte N: Nome
 *   Série: Episódio N                 Série: Arco: Episódio 130       Série: Série 5: Capítulo cinco: Nome
 *   Série: Nome (sem temporada, quando a série tem uma só)            Filme (sem ":") · Filme: Subtítulo
 */
import { lerCsv } from '@/utils/csv'
import { normalizarTitulo } from '@/utils/letterboxd'

export const ORIGEM_NETFLIX = 'netflix'
const SEP = ': '

/* ─── datas ────────────────────────────────────────────────────────────────── */

/* as datas do arquivo → 'md' (mês/dia, o padrão do export) ou 'dm' (algum dia passa de 12 no 1º campo) */
export function formatoDasDatas(datas = []) {
  for (const d of datas) {
    const [a, b] = String(d || '').split('/').map(Number)
    if (a > 12 && b <= 12) return 'dm'
    if (b > 12 && a <= 12) return 'md'
  }
  return 'md'
}

/* "8/11/26" → meio-dia local daquele dia (meia-noite viraria o dia anterior em outro fuso) */
export function dataDaNetflix(texto, formato = 'md') {
  const [x, y, z] = String(texto || '').trim().split('/').map(Number)
  if (!x || !y || !z) return null
  const [mes, dia] = formato === 'dm' ? [y, x] : [x, y]
  const ano = z < 100 ? 2000 + z : z
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null
  return new Date(ano, mes - 1, dia, 12).getTime()
}

/* ─── cada linha ───────────────────────────────────────────────────────────── */

const RE_TEMPORADA = /^(?:temporada|season|parte|part|volume|vol\.?|livro|book)\s+(\d{1,3})$/i
const RE_MINISSERIE = /^(?:minisserie|minissérie|limited series|miniseries)$/i
const RE_NUMERO_EP = /^(?:epis[oó]dio|episode|ep\.?|cap[ií]tulo|chapter)\s+(\d{1,4})$/i
const RE_PARTE = /^(?:parte|part)\s+(\d{1,2})$/i // "Minissérie: Parte 2" (episódio) · "…: Parte 1" sem temporada: filme ou episódio

/*
 * O título → { serie, temporada, episodio, numero } | { filme } | null (linha sem nome).
 * Ainda sem decidir os casos de dois sentidos ("Os Donos do Jogo: Profeta" é filme com subtítulo
 * ou episódio?): esses vêm como { talvez: { serie, episodio }, filme } e quem decide é agrupar().
 */
export function lerTitulo(titulo) {
  const texto = String(titulo || '').trim()
  if (!texto || texto.startsWith(':')) return null // " : Episódio 11": a Netflix perdeu o nome da série
  const partes = texto.split(SEP).map((p) => p.trim())
  if (partes.length === 1) return { filme: texto }

  // a temporada: "Temporada 4", "Parte 2", "Minissérie" (= 1), ou "Stranger Things 5" (nome da série + número)
  for (let i = 1; i < partes.length - 1; i++) {
    const serie = partes.slice(0, i).join(SEP)
    const p = partes[i]
    const nTemp = RE_TEMPORADA.exec(p)?.[1]
      || (RE_MINISSERIE.test(p) ? '1' : null)
      || (normalizarTitulo(p).startsWith(normalizarTitulo(serie)) ? /\s(\d{1,3})$/.exec(p)?.[1] : null)
    if (!nTemp) continue
    const resto = partes.slice(i + 1).join(SEP)
    const numero = Number(RE_NUMERO_EP.exec(resto)?.[1] || RE_PARTE.exec(resto)?.[1]) || null
    return { serie, temporada: Number(nTemp), episodio: numero ? null : resto, numero }
  }

  // "Série: Episódio N" / "Série: Arco: Episódio 130": o número sem temporada
  const ultimo = partes[partes.length - 1]
  const numero = Number(RE_NUMERO_EP.exec(ultimo)?.[1]) || null
  if (numero) return { serie: partes.slice(0, -1).join(SEP), temporada: null, episodio: null, numero }

  // "Série: Nome do episódio" ou "Filme: Subtítulo" ("Harry Potter e as Relíquias da Morte: Parte 1" é filme;
  // "O Pacífico: The Pacific: Parte 1", episódio — o filme tenta primeiro)
  const parte = Number(RE_PARTE.exec(ultimo)?.[1]) || null
  return { filme: texto, talvez: { serie: partes.slice(0, -1).join(SEP), temporada: null, episodio: ultimo, numero: parte } }
}

/*
 * O CSV inteiro → { filmes: [{ nome, quando }], series: [{ nome, episodios: [{ temporada, episodio, numero, quando }] }],
 * ignoradas }. O "talvez" vira episódio quando a mesma série aparece em outra linha (é série de
 * verdade); sozinho, fica como filme e, se o TMDB não achar o filme, tenta como série (useImportarNetflix).
 * Repetido (viu duas vezes): fica a data mais recente.
 */
export function agruparNetflix(texto) {
  const linhas = lerCsv(texto).filter((l) => 'Title' in l || 'Título' in l)
  const titulo = (l) => l.Title ?? l['Título'] ?? ''
  const data = (l) => l.Date ?? l.Data ?? ''
  const formato = formatoDasDatas(linhas.map(data))
  const lidas = linhas.map((l) => ({ lido: lerTitulo(titulo(l)), quando: dataDaNetflix(data(l), formato) }))

  // quantas linhas cada nome de série tem (contando os "talvez")
  const contagem = new Map()
  for (const { lido } of lidas) {
    const serie = lido?.serie || lido?.talvez?.serie
    if (serie) contagem.set(serie, (contagem.get(serie) || 0) + 1)
  }

  const filmes = new Map()
  const series = new Map()
  let ignoradas = 0
  const noFilme = (nome, quando, comoSerie = null) => {
    const atual = filmes.get(nome)
    if (!atual) filmes.set(nome, { nome, quando, comoSerie })
    else if ((quando || 0) > (atual.quando || 0)) atual.quando = quando
  }
  const naSerie = (ep, quando) => {
    if (!series.has(ep.serie)) series.set(ep.serie, { nome: ep.serie, episodios: new Map() })
    const s = series.get(ep.serie)
    const chave = `${ep.temporada ?? '?'}|${ep.numero ?? ''}|${normalizarTitulo(ep.episodio || '')}`
    const atual = s.episodios.get(chave)
    if (!atual) s.episodios.set(chave, { temporada: ep.temporada, episodio: ep.episodio, numero: ep.numero, quando })
    else if ((quando || 0) > (atual.quando || 0)) atual.quando = quando
  }

  for (const { lido, quando } of lidas) {
    if (!lido) { ignoradas += 1; continue }
    if (lido.serie) naSerie(lido, quando)
    else if (lido.talvez && (contagem.get(lido.talvez.serie) || 0) > 1) naSerie(lido.talvez, quando)
    else noFilme(lido.filme, quando, lido.talvez || null)
  }
  return {
    filmes: [...filmes.values()],
    series: [...series.values()].map((s) => ({ nome: s.nome, episodios: [...s.episodios.values()] })),
    ignoradas,
  }
}

/* ─── achar no TMDB ────────────────────────────────────────────────────────── */

/*
 * Os nomes para procurar a série no TMDB, do mais exato ao mais solto:
 *   "The Office (U.S.)" → "The Office (U.S.)", "The Office"
 *   "Demon Slayer: Kimetsu no Yaiba: Hashira Training Arc" → … , "Demon Slayer: Kimetsu no Yaiba", "Demon Slayer"
 *   "ONE PIECE: A Série" → … , "ONE PIECE"
 * Tirar um pedaço do fim também tira a temporada/arco que a Netflix põe no nome (aí ela fica desconhecida).
 */
export function nomesParaProcurar(nome) {
  const nomes = []
  const juntar = (n) => { const t = n.trim(); if (t && !nomes.includes(t)) nomes.push(t) }
  const partes = String(nome || '').split(SEP)
  for (let i = partes.length; i >= 1; i--) {
    const n = partes.slice(0, i).join(SEP)
    juntar(n)
    juntar(n.replace(/\s*\([^)]*\)\s*$/, ''))
  }
  return nomes
}

/*
 * Comparação solta de nomes (só aqui): sem espaços e sem o plural de cada palavra —
 * "E.T. – O Extra-terrestre" = "E.T.: O Extraterrestre", "Moradores Indesejados" = "Morador Indesejado",
 * "Ritos de passagem" = "Rito de Passagem".
 */
export const compacto = (t) => normalizarTitulo(t).split(' ').map((p) => (p.length > 2 ? p.replace(/([rz])es$|s$/, '$1') : p)).join('')

/* os pedaços de um nome com traço ou dois-pontos: "The Birdcage - A gaiola das loucas" → ["The Birdcage", "A gaiola das loucas"] */
export const pedacosDoNome = (nome) => String(nome || '').split(/\s+[-–—]\s+|:\s+/).map((p) => p.trim()).filter((p) => compacto(p).length >= 3)

/*
 * O resultado do TMDB é o título da Netflix? 'igual' (o mesmo nome, como no Letterboxd), 'parecido' ou null.
 * Parecido: igual na comparação solta; os dois nomes que a Netflix junta ("The Birdcage - A gaiola das
 * loucas" = original + português); ou o mesmo tamanho (5+ palavras) com só uma palavra trocada
 * ("Zohan – O Agente Bom de Corte" × "Zohan: Um Agente Bom de Corte").
 */
export function comparaTitulo(nome, m) {
  const nomes = [m?.titulo, m?.tituloOriginal].filter(Boolean)
  const alvo = normalizarTitulo(nome)
  if (nomes.some((t) => normalizarTitulo(t) === alvo)) return 'igual'
  const c = compacto(nome)
  if (nomes.some((t) => compacto(t) === c)) return 'parecido'
  const pedacos = pedacosDoNome(nome)
  if (pedacos.length > 1 && pedacos.every((p) => nomes.some((t) => compacto(t) === compacto(p)))) return 'parecido'
  const palavras = alvo.split(' ')
  const umaTrocada = (t) => {
    const outras = normalizarTitulo(t).split(' ')
    return palavras.length >= 5 && outras.length === palavras.length && outras.filter((p, i) => p !== palavras[i]).length === 1
  }
  return nomes.some(umaTrocada) ? 'parecido' : null
}

/* os resultados de uma busca que são o título: os iguais (na ordem do TMDB) e depois os parecidos (só entre os 5 primeiros) */
export function candidatosDoTitulo(resultados = [], nome) {
  const iguais = resultados.filter((m) => comparaTitulo(nome, m) === 'igual')
  const parecidos = resultados.slice(0, 5).filter((m) => comparaTitulo(nome, m) === 'parecido')
  return [...iguais, ...parecidos]
}

/*
 * O episódio do TMDB de cada linha. temporadas: [{ numero, episodios: [{ numero, nome, nomeEn? }] }].
 *   - com o número: na temporada dada; sem a temporada, a contagem corrida (One Piece "Episódio 130"
 *     é o 130º da série, e cada arco é uma temporada no TMDB)
 *   - com o nome: igual (sem acento e pontuação) na temporada dada, ou em qualquer uma se ela não veio;
 *     depois igual na comparação solta (compacto) e "um contém o outro" (5+ letras), só se for um só candidato
 * → { temporada, episodio } ou null
 */
export function acharEpisodio(linha, temporadas = []) {
  const validas = temporadas.filter((t) => Number(t.numero) > 0).sort((a, b) => a.numero - b.numero)
  const naTemporada = linha.temporada ? validas.filter((t) => t.numero === linha.temporada) : validas
  if (linha.numero) {
    if (linha.temporada) {
      const ep = naTemporada[0]?.episodios.find((e) => e.numero === linha.numero)
      return ep ? { temporada: linha.temporada, episodio: ep.numero } : null
    }
    let antes = 0
    for (const t of validas) {
      const ordenados = [...t.episodios].sort((a, b) => a.numero - b.numero)
      if (linha.numero <= antes + ordenados.length) return { temporada: t.numero, episodio: ordenados[linha.numero - antes - 1].numero }
      antes += ordenados.length
    }
    return null
  }
  const alvo = normalizarTitulo(linha.episodio)
  if (!alvo) return null
  const candidatos = naTemporada.flatMap((t) => t.episodios.map((e) => ({ t: t.numero, e })))
  const nomes = (e) => [e.nome, e.nomeEn].map(normalizarTitulo).filter(Boolean)
  const igual = candidatos.filter(({ e }) => nomes(e).includes(alvo))
  if (igual.length) return { temporada: igual[0].t, episodio: igual[0].e.numero }
  const solto = compacto(alvo)
  const quase = candidatos.filter(({ e }) => [e.nome, e.nomeEn].filter(Boolean).some((n) => compacto(n) === solto))
  if (quase.length === 1) return { temporada: quase[0].t, episodio: quase[0].e.numero }
  if (alvo.length < 5) return null
  // "House - Pilot" contém "Pilot"
  const parecido = candidatos.filter(({ e }) => nomes(e).some((n) => n.length >= 5 && (n.includes(alvo) || alvo.includes(n))))
  return parecido.length === 1 ? { temporada: parecido[0].t, episodio: parecido[0].e.numero } : null
}
