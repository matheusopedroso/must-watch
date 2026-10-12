/*
 * O dicionário de jargão: traduzir a NOÇÃO que a pessoa tem para o que o TMDB entende.
 *
 * "Filme comédia besteirol anos 2000" não é uma busca por título — é um palpite com quatro
 * condições ao mesmo tempo. O app já sabia virar "comédia" em gênero e "besteirol" numa
 * palavra-chave, mas tratava a frase como UMA coisa só: ou título, ou diretor, ou keyword.
 * Aqui ela vira várias condições e, lá na frente, um `discover` só.
 *
 * ─── Por que um dicionário e não um modelo ───────────────────────────────────
 * "Besteirol" não é gênero do TMDB. Nem pastelão, nem slasher, nem sessão da tarde. São as
 * palavras que a pessoa usa quando não sabe o título — e são POUCAS e REPETIDAS. Um dicionário
 * escrito à mão cobre a maior parte, de graça e na hora.
 *
 * O encaixe do modelo é `sobrou`: o que o dicionário não reconheceu. É esse resto, e só ele,
 * que valeria mandar para um modelo — uma vez por frase nova, virando linha nova de
 * dicionário. A segunda pessoa que digitar a mesma coisa não custa nada.
 *
 * ─── Palavra-chave por NOME, não por id ──────────────────────────────────────
 * As entradas guardam a palavra em inglês ("spoof"), não o id numérico do TMDB. Id é frágil —
 * chumbar um número errado faz a busca devolver lixo em silêncio, e não dá para conferir sem
 * chamar a API. Quem resolve nome → id é services/jargao.js, uma vez por dia.
 *
 * Testes em tests/jargao.test.mjs.
 */

/* ─── gêneros: os mesmos nomes do catálogo do app ─────────────────────────── */

const GENEROS = [
  { id: 28, nome: 'Ação', tambem: ['acao', 'porradaria'] },
  { id: 12, nome: 'Aventura' },
  { id: 16, nome: 'Animação', tambem: ['animacao', 'desenho', 'desenho animado'] },
  { id: 35, nome: 'Comédia', tambem: ['comedia'] },
  { id: 80, nome: 'Crime', tambem: ['policial'] },
  { id: 99, nome: 'Documentário', tambem: ['documentario', 'doc'] },
  { id: 18, nome: 'Drama' },
  { id: 10751, nome: 'Família', tambem: ['familia', 'infantil'] },
  { id: 14, nome: 'Fantasia' },
  { id: 36, nome: 'História', tambem: ['historia', 'historico', 'epoca'] },
  { id: 27, nome: 'Terror', tambem: ['horror'] },
  { id: 10402, nome: 'Música', tambem: ['musica', 'musical'] },
  { id: 9648, nome: 'Mistério', tambem: ['misterio'] },
  { id: 10749, nome: 'Romance', tambem: ['romantico'] },
  { id: 878, nome: 'Ficção científica', tambem: ['ficcao cientifica', 'ficcao', 'sci fi', 'scifi'] },
  { id: 53, nome: 'Suspense', tambem: ['thriller'] },
  { id: 10752, nome: 'Guerra' },
  { id: 37, nome: 'Faroeste', tambem: ['western'] },
]

/* ─── origem: o buraco real da Busca de hoje ──────────────────────────────── */

const ORIGENS = [
  { rotulo: 'Francês', termos: ['frances', 'franca', 'francesa'], params: { with_original_language: 'fr' } },
  { rotulo: 'Coreano', termos: ['coreano', 'coreia', 'coreana'], params: { with_original_language: 'ko' } },
  { rotulo: 'Japonês', termos: ['japones', 'japao', 'japonesa'], params: { with_original_language: 'ja' } },
  { rotulo: 'Espanhol', termos: ['espanhol', 'espanha', 'espanhola'], params: { with_original_language: 'es' } },
  { rotulo: 'Italiano', termos: ['italiano', 'italia', 'italiana'], params: { with_original_language: 'it' } },
  { rotulo: 'Brasileiro', termos: ['brasileiro', 'brasil', 'brasileira', 'nacional'], params: { with_original_language: 'pt', with_origin_country: 'BR' } },
  { rotulo: 'Alemão', termos: ['alemao', 'alemanha', 'alema'], params: { with_original_language: 'de' } },
  { rotulo: 'Sueco', termos: ['sueco', 'suecia', 'nordico', 'escandinavo'], params: { with_original_language: 'sv' } },
  { rotulo: 'Indiano', termos: ['indiano', 'india', 'bollywood'], params: { with_original_language: 'hi' } },
  { rotulo: 'Chinês', termos: ['chines', 'china', 'chinesa'], params: { with_original_language: 'zh' } },
  { rotulo: 'Americano', termos: ['americano', 'eua', 'hollywood'], params: { with_original_language: 'en' } },
]

/* ─── o jargão: o que o TMDB só tem como palavra-chave (em inglês) ────────── */

/*
 * `palavras` são termos de busca do TMDB (search/keyword), não ids. O serviço resolve e
 * guarda; uma entrada que o TMDB não conhecer simplesmente não entra na busca.
 *
 * `params` pode trazer qualquer filtro junto — "sessão da tarde" não é uma palavra-chave, é
 * uma época com um tipo de filme. Uma linha do dicionário precisa carregar o conjunto inteiro.
 */
export const JARGOES = [
  { rotulo: 'Besteirol', termos: ['besteirol', 'besteirol americano'], palavras: ['spoof', 'parody'] },
  { rotulo: 'Pastelão', termos: ['pastelao'], palavras: ['slapstick'] },
  { rotulo: 'Comédia romântica', termos: ['comedia romantica', 'romcom', 'rom com'], params: { with_genres: '35,10749' } },
  { rotulo: 'Slasher', termos: ['slasher'], palavras: ['slasher'] },
  { rotulo: 'Found footage', termos: ['found footage', 'camera na mao'], palavras: ['found footage'] },
  { rotulo: 'Zumbi', termos: ['zumbi', 'zumbis', 'zombie'], palavras: ['zombie'] },
  { rotulo: 'Sobrenatural', termos: ['sobrenatural', 'assombracao', 'casa assombrada'], palavras: ['haunting', 'supernatural'] },
  { rotulo: 'Cult', termos: ['cult', 'cultuado'], palavras: ['cult film'] },
  { rotulo: 'Pé no chão', termos: ['pe no chao', 'realista'], palavras: ['based on true story'] },
  { rotulo: 'Baseado em fatos', termos: ['baseado em fatos', 'fatos reais', 'historia real'], palavras: ['based on true story'] },
  { rotulo: 'Distopia', termos: ['distopia', 'distopico', 'pos apocaliptico', 'apocalipse'], palavras: ['dystopia', 'post-apocalyptic'] },
  { rotulo: 'Viagem no tempo', termos: ['viagem no tempo'], palavras: ['time travel'] },
  { rotulo: 'Assalto', termos: ['assalto', 'golpe', 'heist'], palavras: ['heist'] },
  { rotulo: 'Máfia', termos: ['mafia', 'gangster'], palavras: ['mafia', 'gangster'] },
  { rotulo: 'Super-herói', termos: ['super heroi', 'heroi', 'herois', 'quadrinhos'], palavras: ['superhero'] },
  { rotulo: 'Espionagem', termos: ['espionagem', 'espiao'], palavras: ['spy'] },
  { rotulo: 'Tribunal', termos: ['tribunal', 'juri', 'advogado'], palavras: ['courtroom'] },
  { rotulo: 'Esporte', termos: ['esporte', 'esportivo', 'futebol'], palavras: ['sport'] },
  { rotulo: 'Comida', termos: ['comida', 'culinaria', 'gastronomia', 'cozinha'], palavras: ['food', 'cooking'] },
  { rotulo: 'Feel good', termos: ['feel good', 'pra cima', 'levantar o astral'], palavras: ['feel-good'] },
  { rotulo: 'Água com açúcar', termos: ['agua com acucar', 'acucarado'], params: { with_genres: '10749', 'vote_average.gte': 6 } },
  { rotulo: 'Suspense psicológico', termos: ['suspense psicologico', 'psicologico'], palavras: ['psychological thriller'] },
  { rotulo: 'Sessão da tarde', termos: ['sessao da tarde', 'sessao da tarde da globo'], params: { with_genres: '35|12|10751', 'primary_release_date.gte': '1985-01-01', 'primary_release_date.lte': '1999-12-31' } },
  { rotulo: 'Clássico', termos: ['classico', 'antigo', 'preto e branco'], params: { 'primary_release_date.lte': '1979-12-31', 'vote_count.gte': 300 } },
  { rotulo: 'Cabeça', termos: ['cabeca', 'filme cabeca', 'arthouse', 'autoral'], palavras: ['arthouse'] },
  { rotulo: 'Violento', termos: ['violento', 'violencia', 'sangrento', 'gore', 'pesado'], params: { certification_country: 'US', certification: 'R|NC-17' } },
  { rotulo: 'Aclamado', termos: ['aclamado', 'premiado', 'oscar', 'melhores'], params: { 'vote_average.gte': 7.5, 'vote_count.gte': 600 } },
  { rotulo: 'Curto', termos: ['curto', 'curtinho', 'rapido'], params: { 'with_runtime.lte': 100 } },
  { rotulo: 'Longo', termos: ['longo', 'epico', 'maratona'], params: { 'with_runtime.gte': 150 } },
]

/* ─── normalizar: sem acento, sem caixa, sem pontuação ────────────────────── */

export const semAcentos = (valor) => String(valor || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLocaleLowerCase('pt-BR')
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

/* palavras que não dizem nada sozinhas e não podem virar "não entendi" */
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'ou', 'um', 'uma', 'uns', 'umas',
  'o', 'a', 'os', 'as', 'em', 'no', 'na', 'nos', 'nas', 'com', 'sem', 'para', 'pra', 'por',
  'que', 'quero', 'ver', 'assistir', 'algo', 'alguma', 'coisa', 'tipo', 'anos', 'ano', 'decada'])

/* ─── década e ano ────────────────────────────────────────────────────────── */

/*
 * "anos 2000", "anos 80", "década de 90", "de 2015" — e também o ano solto.
 * "anos 80" é 1980–1989; "anos 2000" é a década, não o ano 2000. É assim que se fala.
 */
export function faixaDeAnos(texto) {
  const t = semAcentos(texto)

  const decada = /(?:anos|decada(?:\s+de)?)\s+(\d{2,4})/.exec(t)
  if (decada) {
    const n = Number(decada[1])
    const inicio = n >= 1000 ? n : (n >= 30 ? 1900 + n : 2000 + n)
    return { de: inicio, ate: inicio + 9, rotulo: `Anos ${decada[1]}` }
  }

  const ano = /\b(19\d{2}|20\d{2})\b/.exec(t)
  if (ano) return { de: Number(ano[1]), ate: Number(ano[1]), rotulo: ano[1] }

  return null
}

/* ─── a leitura da frase ──────────────────────────────────────────────────── */

const TIPOS_NA_FRASE = [
  { tipo: 'serie', termos: ['serie', 'series', 'seriado', 'temporada'] },
  { tipo: 'filme', termos: ['filme', 'filmes', 'longa'] },
]

/* junta parâmetros sem um apagar o outro: mesmo campo vira OR, limite vira o mais restritivo */
export function juntarParams(base, extra) {
  const p = { ...base }
  for (const [campo, valor] of Object.entries(extra || {})) {
    if (p[campo] === undefined) { p[campo] = valor; continue }
    if (campo.endsWith('.gte')) { p[campo] = maior(p[campo], valor); continue }
    if (campo.endsWith('.lte')) { p[campo] = menor(p[campo], valor); continue }
    if (p[campo] === valor) continue
    // dois valores no mesmo campo: qualquer um serve (OR do TMDB)
    p[campo] = [...new Set(`${p[campo]}|${valor}`.split('|'))].join('|')
  }
  return p
}
const maior = (a, b) => (String(a) > String(b) ? a : b)
const menor = (a, b) => (String(a) < String(b) ? a : b)

const campoData = (tipo, lado) => (tipo === 'serie' ? `first_air_date.${lado}` : `primary_release_date.${lado}`)

/*
 * Lê a frase e devolve:
 *   tipo       'filme' | 'serie' (o padrão é filme: é o que a pessoa quer dizer com "um filme")
 *   params     o que já dá para mandar ao `discover` sem perguntar a ninguém
 *   palavras   termos de palavra-chave em INGLÊS, para o serviço resolver em id
 *   entendido  [{ rotulo }] — o que a tela mostra como chip, para a pessoa conferir
 *   sobrou     o que ninguém reconheceu: é o encaixe do modelo, e nada mais
 *
 * O casamento é do termo MAIS LONGO para o mais curto, senão "comedia romantica" seria lido
 * como "comedia" e o resto viraria sobra.
 */
export function interpretar(frase) {
  const original = semAcentos(frase)
  if (!original) return { tipo: 'filme', params: {}, palavras: [], entendido: [], sobrou: [] }

  let resto = ` ${original} `
  const entendido = []
  let params = {}
  const palavras = []

  const consumir = (termo) => {
    const antes = resto
    resto = resto.replace(new RegExp(`\\s${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s`, 'g'), ' ')
    return resto !== antes
  }

  // 1. tipo
  let tipo = 'filme'
  let tipoDito = false
  for (const t of TIPOS_NA_FRASE) {
    for (const termo of t.termos) {
      if (!consumir(termo)) continue
      if (!tipoDito) { tipo = t.tipo; tipoDito = true; entendido.push({ rotulo: t.tipo === 'serie' ? 'Série' : 'Filme' }) }
    }
  }

  // 2. década/ano (antes do resto: "anos 2000" some inteiro e não deixa "2000" solto)
  const anos = faixaDeAnos(original)
  if (anos) {
    params = juntarParams(params, {
      [campoData(tipo, 'gte')]: `${anos.de}-01-01`,
      [campoData(tipo, 'lte')]: `${anos.ate}-12-31`,
    })
    entendido.push({ rotulo: anos.rotulo })
    resto = resto.replace(/\s(?:anos|decada(?:\s+de)?)\s+\d{2,4}\s/g, ' ').replace(/\s(?:19|20)\d{2}\s/g, ' ')
  }

  // 3. jargão e origem, do termo mais longo para o mais curto
  const entradas = [...JARGOES, ...ORIGENS]
    .flatMap((e) => e.termos.map((termo) => ({ ...e, termo: semAcentos(termo) })))
    .sort((a, b) => b.termo.length - a.termo.length)
  for (const entrada of entradas) {
    if (entendido.some((x) => x.rotulo === entrada.rotulo)) continue
    if (!consumir(entrada.termo)) continue
    if (entrada.params) params = juntarParams(params, entrada.params)
    if (entrada.palavras) palavras.push(...entrada.palavras)
    entendido.push({ rotulo: entrada.rotulo })
  }

  // 4. gênero (depois do jargão: "comédia romântica" já saiu inteira)
  for (const g of GENEROS) {
    const nomes = [semAcentos(g.nome), ...(g.tambem || [])].sort((a, b) => b.length - a.length)
    for (const nome of nomes) {
      if (!consumir(nome)) continue
      params = juntarParams(params, { with_genres: String(g.id) })
      entendido.push({ rotulo: g.nome })
      break
    }
  }

  const sobrou = resto.split(' ').filter((p) => p && !VAZIAS.has(p))
  return { tipo, params, palavras: [...new Set(palavras)], entendido, sobrou }
}

/* a frase diz alguma coisa que o app saiba buscar? */
export const entendeu = (leitura) => Boolean(leitura?.entendido?.length)

/* ─── a frase contra o que a pessoa já salvou (sem consultar nada) ─────────── */

/*
 * O que dá para conferir só com o que o item salvo traz (tipo, gêneros, ano). Palavra-chave
 * ("besteirol"), idioma, classificação, nota e duração NÃO dá: o item do Quero ver não guarda
 * isso. Uma frase que pede qualquer coisa fora desta lista não olha o que a pessoa salvou —
 * melhor não oferecer do que oferecer um "besteirol" que não é besteirol.
 */
const CAMPOS_LOCAIS = new Set([
  'with_genres',
  'primary_release_date.gte', 'primary_release_date.lte',
  'first_air_date.gte', 'first_air_date.lte',
])

export function leituraVerificavel(leitura) {
  if (!leitura?.entendido?.length || leitura.palavras?.length) return false
  return Object.keys(leitura.params || {}).every((campo) => CAMPOS_LOCAIS.has(campo))
}

/*
 * O item salvo casa com a frase? `with_genres` segue o TMDB: "|" é qualquer um, "," é todos
 * ("comédia romântica" = 35,10749). Ano: só pelo ano do item, sem ano não casa.
 */
export function casaComLeitura(midia, leitura) {
  if (!midia || midia.tipo !== (leitura?.tipo || 'filme')) return false
  const p = leitura?.params || {}

  if (p.with_genres) {
    const generos = new Set(midia.generoIds || [])
    const algumGrupo = String(p.with_genres).split('|')
      .some((grupo) => grupo.split(',').every((id) => generos.has(Number(id))))
    if (!algumGrupo) return false
  }

  const de = p['primary_release_date.gte'] || p['first_air_date.gte']
  const ate = p['primary_release_date.lte'] || p['first_air_date.lte']
  if (de || ate) {
    const ano = Number(midia.ano)
    if (!ano) return false
    if (de && ano < Number(String(de).slice(0, 4))) return false
    if (ate && ano > Number(String(ate).slice(0, 4))) return false
  }
  return true
}
