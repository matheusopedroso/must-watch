/*
 * Premiações (tela "Indicados", views/PremiosView.vue): Oscar, Globo de Ouro, BAFTA, Emmy e os
 * festivais de Cannes, Veneza e Berlim, de 2000 até hoje. Só REGRA: o app usa a lista de
 * premiações e categorias (nomes em português do Brasil, fixos aqui); o servidor
 * (functions/premios.js, via utils/paraServidor.js) usa a leitura das páginas.
 *
 * A fonte é a página de cada cerimônia na Wikipédia em inglês ("98th Academy Awards",
 * "2025 Cannes Film Festival"): o Wikidata tem os indicados do Oscar, mas quase nada dos outros.
 * Formatos lidos (tests/premiacoes.test.mjs):
 *   cerimônias  {{Award category|…|[[Academy Award for Best Picture|Best Picture]]}}  (ou cabeçalho "!" da tabela)
 *               * '''''[[Vencedor]]'' – …''' ‡        ** ''[[Indicado]]'' – …
 *   festivais   "Official Awards": * [[Palme d'Or]]: ''[[Filme]]'' by [[Diretor]]
 *               "Official Selection" → "In Competition": a tabela (ou lista) dos filmes da competição
 */

const T = (chave, nome, regra, extra = {}) => ({ chave, nome, regra, tipo: 'obra', midia: 'filme', ...extra })
const P = (chave, nome, regra, extra = {}) => T(chave, nome, regra, { tipo: 'pessoa', ...extra })
const SERIE = { midia: 'serie' }
const PRINCIPAL = { principal: true }

/*
 * As premiações. `regra`: o alvo do link da categoria (sem o começo comum `prefixo`, minúsculo,
 * traços unificados). `numero(ano)`: a edição daquele ano. `maior`: o prêmio principal do
 * festival, o único com os concorrentes (os filmes da competição); os outros só têm o vencedor.
 */
export const PREMIOS = [
  {
    id: 'oscar', nome: 'Oscar', mes: 3, numero: (ano) => ano - 1928,
    pagina: (ano) => `${ordinal(ano - 1928)} Academy Awards`,
    prefixo: 'academy award for ',
    categorias: [
      T('filme', 'Melhor Filme', /^best (motion )?picture$/, PRINCIPAL),
      P('direcao', 'Melhor Direção', /^best direct(or|ing)$/, PRINCIPAL),
      P('ator', 'Melhor Ator', /^best actor( in a leading role)?$/, PRINCIPAL),
      P('atriz', 'Melhor Atriz', /^best actress( in a leading role)?$/, PRINCIPAL),
      P('ator-coadjuvante', 'Melhor Ator Coadjuvante', /^best supporting actor$|^best actor in a supporting role$/, PRINCIPAL),
      P('atriz-coadjuvante', 'Melhor Atriz Coadjuvante', /^best supporting actress$|^best actress in a supporting role$/, PRINCIPAL),
      T('roteiro-original', 'Melhor Roteiro Original', /original screenplay\)?$/, PRINCIPAL),
      T('roteiro-adaptado', 'Melhor Roteiro Adaptado', /adapted screenplay\)?$|screenplay based on/, PRINCIPAL),
      T('animacao', 'Melhor Animação', /^best animated feature/, PRINCIPAL),
      T('internacional', 'Melhor Filme Internacional', /^best (international feature|foreign language) film$/, PRINCIPAL),
      T('documentario', 'Melhor Documentário', /^best documentary feature/),
      T('fotografia', 'Melhor Fotografia', /^best cinematography$/),
      T('montagem', 'Melhor Montagem', /^best film editing$/),
      T('trilha', 'Melhor Trilha Sonora', /^best original score$/),
      T('cancao', 'Melhor Canção Original', /^best original song$/),
      T('efeitos', 'Melhores Efeitos Visuais', /^best visual effects$/),
      T('figurino', 'Melhor Figurino', /^best costume design/),
      T('design', 'Melhor Design de Produção', /^best (production design|art direction)/),
      T('maquiagem', 'Melhor Maquiagem e Penteado', /^best makeup/),
      T('som', 'Melhor Som', /^best (sound( mixing)?|achievement in sound)$/),
      T('edicao-som', 'Melhor Edição de Som', /^best sound editing$/),
      T('escalacao', 'Melhor Escalação de Elenco', /casting$/),
    ],
  },
  {
    id: 'globo', nome: 'Globo de Ouro', mes: 1, numero: (ano) => ano - 1943,
    pagina: (ano) => `${ordinal(ano - 1943)} Golden Globe Awards`,
    prefixo: 'golden globe award for ',
    categorias: [
      T('filme-drama', 'Melhor Filme – Drama', /^best motion picture - drama$/, PRINCIPAL),
      T('filme-comedia', 'Melhor Filme – Comédia ou Musical', /^best motion picture - (musical or comedy|comedy or musical)$/, PRINCIPAL),
      T('animacao', 'Melhor Animação', /^best animated feature/, PRINCIPAL),
      T('lingua-estrangeira', 'Melhor Filme em Língua Não Inglesa', /^best (foreign language film|non-english language film|motion picture - non-english language)$/, PRINCIPAL),
      P('direcao', 'Melhor Direção', /^best director( - motion picture)?$/, PRINCIPAL),
      P('ator-drama', 'Melhor Ator em Filme – Drama', /^best actor (- |in a )motion picture (- )?drama$/, PRINCIPAL),
      P('atriz-drama', 'Melhor Atriz em Filme – Drama', /^best actress (- |in a )motion picture (- )?drama$/, PRINCIPAL),
      P('ator-comedia', 'Melhor Ator em Filme – Comédia ou Musical', /^best actor (- |in a )motion picture (- )?(musical or comedy|comedy or musical)$/, PRINCIPAL),
      P('atriz-comedia', 'Melhor Atriz em Filme – Comédia ou Musical', /^best actress (- |in a )motion picture (- )?(musical or comedy|comedy or musical)$/, PRINCIPAL),
      P('ator-coadjuvante', 'Melhor Ator Coadjuvante em Filme', /^best (supporting actor|actor in a supporting role)( -| in a| in any)? motion picture$/),
      P('atriz-coadjuvante', 'Melhor Atriz Coadjuvante em Filme', /^best (supporting actress|actress in a supporting role)( -| in a| in any)? motion picture$/),
      T('roteiro', 'Melhor Roteiro', /^best screenplay( - motion picture)?$/),
      T('trilha', 'Melhor Trilha Sonora', /^best original score( - motion picture)?$/),
      T('cancao', 'Melhor Canção Original', /^best original song( - motion picture)?$/),
      T('bilheteria', 'Conquista em Cinema e Bilheteria', /box office/),
      T('serie-drama', 'Melhor Série – Drama', /^best television series - drama$/, { ...SERIE, ...PRINCIPAL }),
      T('serie-comedia', 'Melhor Série – Comédia ou Musical', /^best television series - (musical or comedy|comedy or musical)$/, { ...SERIE, ...PRINCIPAL }),
      T('minisserie', 'Melhor Minissérie ou Telefilme', /^best (mini-?series|limited)/, { ...SERIE, ...PRINCIPAL }),
      P('ator-serie-drama', 'Melhor Ator em Série – Drama', /^best actor (- |in a )television series (- )?drama$/, SERIE),
      P('atriz-serie-drama', 'Melhor Atriz em Série – Drama', /^best actress (- |in a )television series (- )?drama$/, SERIE),
      P('ator-serie-comedia', 'Melhor Ator em Série – Comédia ou Musical', /^best actor (- |in a )television series (- )?(musical or comedy|comedy or musical)$/, SERIE),
      P('atriz-serie-comedia', 'Melhor Atriz em Série – Comédia ou Musical', /^best actress (- |in a )television series (- )?(musical or comedy|comedy or musical)$/, SERIE),
      P('ator-minisserie', 'Melhor Ator em Minissérie ou Telefilme', /^best actor (- |in a )(mini-?series|limited)/, SERIE),
      P('atriz-minisserie', 'Melhor Atriz em Minissérie ou Telefilme', /^best actress (- |in a )(mini-?series|limited)/, SERIE),
    ],
  },
  {
    id: 'bafta', nome: 'BAFTA', mes: 2, numero: (ano) => ano - 1947,
    pagina: (ano) => `${ordinal(ano - 1947)} British Academy Film Awards`,
    prefixo: 'bafta award for ',
    categorias: [
      T('filme', 'Melhor Filme', /^best film$/, PRINCIPAL),
      T('britanico', 'Melhor Filme Britânico', /british film$/, PRINCIPAL),
      P('direcao', 'Melhor Direção', /^best direction$/, PRINCIPAL),
      P('ator', 'Melhor Ator', /^best actor in a leading role$/, PRINCIPAL),
      P('atriz', 'Melhor Atriz', /^best actress in a leading role$/, PRINCIPAL),
      P('ator-coadjuvante', 'Melhor Ator Coadjuvante', /^best actor in a supporting role$/, PRINCIPAL),
      P('atriz-coadjuvante', 'Melhor Atriz Coadjuvante', /^best actress in a supporting role$/, PRINCIPAL),
      T('roteiro-original', 'Melhor Roteiro Original', /^best original screenplay$/),
      T('roteiro-adaptado', 'Melhor Roteiro Adaptado', /^best adapted screenplay$/),
      T('animacao', 'Melhor Animação', /^best animated film$/, PRINCIPAL),
      T('lingua-estrangeira', 'Melhor Filme em Língua Não Inglesa', /not in the english language$/, PRINCIPAL),
      T('documentario', 'Melhor Documentário', /^best documentary$/),
      T('fotografia', 'Melhor Fotografia', /^best cinematography$/),
      T('montagem', 'Melhor Montagem', /^best editing$/),
      T('trilha', 'Melhor Trilha Sonora', /^best (original )?(film )?music$/),
      T('figurino', 'Melhor Figurino', /^best costume design$/),
      T('design', 'Melhor Design de Produção', /^best production design$/),
      T('maquiagem', 'Melhor Maquiagem e Penteado', /^best makeup/),
      T('efeitos', 'Melhores Efeitos Visuais', /^best special visual effects$|^best visual effects$/),
      T('som', 'Melhor Som', /^best sound$/),
      T('escalacao', 'Melhor Escalação de Elenco', /^best casting$/),
    ],
  },
  {
    id: 'emmy', nome: 'Emmy', mes: 9, numero: (ano) => ano - 1948,
    pagina: (ano) => `${ordinal(ano - 1948)} Primetime Emmy Awards`,
    prefixo: 'primetime emmy award for ',
    categorias: [
      T('serie-drama', 'Melhor Série Dramática', /^outstanding drama series$/, { ...SERIE, ...PRINCIPAL }),
      T('serie-comedia', 'Melhor Série de Comédia', /^outstanding comedy series$/, { ...SERIE, ...PRINCIPAL }),
      T('serie-limitada', 'Melhor Série Limitada ou Antologia', /^outstanding (limited|miniseries)/, { ...SERIE, ...PRINCIPAL }),
      T('telefilme', 'Melhor Telefilme', /^outstanding television movie$|^outstanding made for television movie$/),
      P('ator-drama', 'Melhor Ator em Série Dramática', /^outstanding lead actor in a drama series$/, { ...SERIE, ...PRINCIPAL }),
      P('atriz-drama', 'Melhor Atriz em Série Dramática', /^outstanding lead actress in a drama series$/, { ...SERIE, ...PRINCIPAL }),
      P('ator-comedia', 'Melhor Ator em Série de Comédia', /^outstanding lead actor in a comedy series$/, { ...SERIE, ...PRINCIPAL }),
      P('atriz-comedia', 'Melhor Atriz em Série de Comédia', /^outstanding lead actress in a comedy series$/, { ...SERIE, ...PRINCIPAL }),
      P('ator-limitada', 'Melhor Ator em Série Limitada ou Telefilme', /^outstanding lead actor in a (limited|miniseries)/, SERIE),
      P('atriz-limitada', 'Melhor Atriz em Série Limitada ou Telefilme', /^outstanding lead actress in a (limited|miniseries)/, SERIE),
      P('ator-coadjuvante-drama', 'Melhor Ator Coadjuvante em Série Dramática', /^outstanding supporting actor in a drama series$/, SERIE),
      P('atriz-coadjuvante-drama', 'Melhor Atriz Coadjuvante em Série Dramática', /^outstanding supporting actress in a drama series$/, SERIE),
      P('ator-coadjuvante-comedia', 'Melhor Ator Coadjuvante em Série de Comédia', /^outstanding supporting actor in a comedy series$/, SERIE),
      P('atriz-coadjuvante-comedia', 'Melhor Atriz Coadjuvante em Série de Comédia', /^outstanding supporting actress in a comedy series$/, SERIE),
    ],
  },
  {
    id: 'cannes', nome: 'Cannes', festival: true, maior: 'palma', mes: 5, numero: (ano) => ano - 1946,
    pagina: (ano) => `${ano} Cannes Film Festival`,
    prefixo: '',
    categorias: [
      T('palma', 'Palma de Ouro', /^palme d'or$/, PRINCIPAL),
      T('grande-premio', 'Grande Prêmio', /^grand prix \(cannes film festival\)$/, PRINCIPAL),
      P('direcao', 'Melhor Direção', /^best director award \(cannes film festival\)$|^cannes film festival award for best director$/, PRINCIPAL),
      P('atriz', 'Melhor Atriz', /^best actress award \(cannes film festival\)$|^cannes film festival award for best actress$/, PRINCIPAL),
      P('ator', 'Melhor Ator', /^best actor award \(cannes film festival\)$|^cannes film festival award for best actor$/, PRINCIPAL),
      T('roteiro', 'Melhor Roteiro', /^best screenplay award \(cannes film festival\)$|^cannes film festival award for best screenplay$/),
      T('juri', 'Prêmio do Júri', /^jury prize \(cannes film festival\)$/),
    ],
  },
  {
    id: 'veneza', nome: 'Veneza', festival: true, maior: 'leao', mes: 9, numero: (ano) => ano - 1943,
    pagina: (ano) => `${ordinal(ano - 1943)} Venice International Film Festival`,
    prefixo: '',
    categorias: [
      T('leao', 'Leão de Ouro', /^golden lion$/, PRINCIPAL),
      T('grande-juri', 'Grande Prêmio do Júri', /^grand (special )?jury prize \(venice film festival\)$/, PRINCIPAL),
      P('direcao', 'Leão de Prata de Melhor Direção', /^silver lion( for best direction)?$/, PRINCIPAL),
      P('atriz', 'Copa Volpi de Melhor Atriz', /^volpi cup for best actress$/, PRINCIPAL),
      P('ator', 'Copa Volpi de Melhor Ator', /^volpi cup for best actor$/, PRINCIPAL),
      T('roteiro', 'Melhor Roteiro', /^venice film festival award for best screenplay$|^golden osella for best screenplay$/),
      T('especial', 'Prêmio Especial do Júri', /^special jury prize \(venice film festival\)$/),
    ],
  },
  {
    id: 'berlim', nome: 'Berlim', festival: true, maior: 'urso', mes: 2, numero: (ano) => ano - 1950,
    pagina: (ano) => `${ordinal(ano - 1950)} Berlin International Film Festival`,
    prefixo: '',
    categorias: [
      T('urso', 'Urso de Ouro', /^golden bear$/, PRINCIPAL),
      T('grande-juri', 'Urso de Prata – Grande Prêmio do Júri', /^silver bear grand jury prize$/, PRINCIPAL),
      T('juri', 'Urso de Prata – Prêmio do Júri', /^silver bear jury prize$|^alfred bauer prize$/),
      P('direcao', 'Urso de Prata de Melhor Direção', /^silver bear for best director$/, PRINCIPAL),
      P('atuacao', 'Urso de Prata de Melhor Atuação', /^silver bear for best leading performance$/, PRINCIPAL),
      P('coadjuvante', 'Urso de Prata de Atuação Coadjuvante', /^silver bear for best supporting performance$/),
      P('ator', 'Urso de Prata de Melhor Ator', /^silver bear for best actor$/, PRINCIPAL),
      P('atriz', 'Urso de Prata de Melhor Atriz', /^silver bear for best actress$/, PRINCIPAL),
      T('roteiro', 'Urso de Prata de Melhor Roteiro', /^silver bear for best screenplay$/),
    ],
  },
]

export const PRIMEIRO_ANO = 2000
export const premioDe = (id) => PREMIOS.find((p) => p.id === id) || null
export const categoriaDe = (premio, chave) => premio?.categorias.find((c) => c.chave === chave) || null

/* o título e a descrição da página de uma edição (aba do navegador e Google) */
export const tituloDaEdicao = (premio, ano) => `${premio.nome} ${ano}: indicados e vencedores`
export const descricaoDaEdicao = (premio, ano) => `Todos os indicados e vencedores ${premio.festival ? 'do Festival de' : 'do'} ${premio.nome} ${ano}`
  + ', com onde assistir no Brasil, os que têm dublagem e quantos você já viu.'

/* 1st, 2nd, 3rd, 4th… 11th, 12th, 13th… 21st, 22nd, 83rd */
export function ordinal(n) {
  const resto100 = n % 100
  if (resto100 >= 11 && resto100 <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`
}

/*
 * Os anos que a tela oferece, do mais novo ao mais velho: até o ano atual, quando a cerimônia
 * daquele ano já deve ter acontecido (mês da cerimônia; o do ano que vem ainda não).
 */
export function anosDoPremio(premio, agora = new Date()) {
  const atual = agora.getFullYear()
  const ultimo = agora.getMonth() + 1 >= (premio?.mes || 12) ? atual : atual - 1
  const anos = []
  for (let a = ultimo; a >= PRIMEIRO_ANO; a--) anos.push(a)
  return anos
}

/* ─── a página da Wikipédia ────────────────────────────────────────────────── */

const minusculo = (t) => String(t || '').toLowerCase().replace(/[–—−]/g, '-').replace(/_/g, ' ').replace(/\s+/g, ' ').trim()

/*
 * A categoria pelo link do cabeçalho → { chave, … } | null. O alvo ("Academy Award for Best Picture")
 * e, sem bater, o texto do link com o começo da premiação ([[Best Actor in a Leading Role]] é um
 * redirecionamento sem o "Academy Award for").
 */
export function categoriaDoLink(premio, alvo, rotulo = '') {
  for (const bruto of [alvo, rotulo && premio.prefixo + rotulo, premio.prefixo + alvo]) {
    let t = minusculo(bruto)
    if (!t) continue
    if (premio.prefixo) {
      if (!t.startsWith(premio.prefixo)) continue
      t = t.slice(premio.prefixo.length)
    }
    // os nomes novos do Globo ("Best Performance by an Actor…", "Best Male Actor…") como os de antes
    t = t.replace(/performance by an? /, '').replace(/\bmale actor\b/, 'actor').replace(/\bfemale actor\b/, 'actress')
    const cat = premio.categorias.find((c) => c.regra.test(t))
    if (cat) return cat
  }
  return null
}

const RE_LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g

/* tira as notas, as referências e os modelos que só enfeitam (a adaga do vencedor, "posth.") */
export function limparLinha(linha) {
  let t = String(linha || '')
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(small|span|sup|br)[^>]*>/g, ' ')
    .replace(/&nbsp;|&ndash;/g, (m) => (m === '&ndash;' ? '–' : ' '))
    .replace(/\{\{\s*(?:nbsp|spaces|snd|ndash)\s*\}\}/gi, (m) => (/snd|ndash/i.test(m) ? ' – ' : ' '))
  // modelos: os de enfeite somem, os que embrulham o texto ({{small|x}}, {{nowrap|x}}) ficam com ele
  for (let i = 0; i < 4; i++) {
    t = t.replace(/\{\{\s*(?:efn|refn|sfn|r|ref|cite[^|}]*|double[ -]?dagger|dagger|abbr|tooltip|hs|sup)\b[^{}]*\}\}/gi, '')
      .replace(/\{\{\s*(?:small|nowrap|nobr|lang\|[a-z-]+|sort\|[^|{}]*)\|([^{}]*)\}\}/gi, '$1')
  }
  return t.replace(/\s+/g, ' ').trim()
}

const textoDoLink = (alvo, rotulo) => (rotulo || alvo).replace(/\s*\((?:[^()]*\b(?:film|series|miniseries|TV|actor|actress|director|filmmaker|producer)\b[^()]*)\)\s*$/i, '').trim()

/*
 * Uma linha de indicado → { obra, nome, pessoa } (obra: o alvo do link na Wikipédia, ou null
 * quando o título não tem página). A obra é o primeiro link em itálico (''[[Filme]]''); a pessoa,
 * o primeiro link antes dela (atuação/direção: "[[Ator]] – ''[[Filme]]'' as …").
 */
export function lerIndicado(linha, { pessoa = false } = {}) {
  const t = limparLinha(linha).replace(/'''/g, '')
  let obra = null
  let nome = null
  let posObra = -1
  for (const m of t.matchAll(/''(.+?)''/g)) {
    const dentro = m[1]
    const link = [...dentro.matchAll(RE_LINK)][0]
    if (link) { obra = link[1].trim(); nome = textoDoLink(link[1], link[2]); posObra = m.index; break }
    const solto = dentro.replace(/\[\[|\]\]/g, '').trim()
    if (solto && !nome) { nome = solto; posObra = m.index; break }
  }
  if (!nome) {
    // sem itálico: o primeiro link (algumas tabelas antigas)
    const link = [...t.matchAll(RE_LINK)][pessoa ? 1 : 0]
    if (link) { obra = link[1].trim(); nome = textoDoLink(link[1], link[2]); posObra = link.index }
  }
  let quem = null
  if (pessoa) {
    const antes = posObra >= 0 ? t.slice(0, posObra) : t
    const link = [...antes.matchAll(RE_LINK)][0]
    quem = link ? textoDoLink(link[1], link[2]) : antes.replace(/[–\-:,]\s*$|\bfor\s*$/g, '').replace(/^\W+/, '').trim() || null
  }
  return nome ? { obra, nome, pessoa: quem } : null
}

const ehVencedor = (bruta) => /^\**\s*'''/.test(bruta) || /‡|double[ -]?dagger/i.test(bruta)

/* o texto de um cabeçalho de tabela ("! style=…| [[Alvo|Drama]]" → "Drama") */
const textoDoCabecalho = (parte) => {
  const t = String(parte || '').replace(RE_LINK, (m, alvo, rotulo) => rotulo || alvo).replace(/'{2,}/g, '')
  return (t.includes('|') ? t.slice(t.lastIndexOf('|') + 1) : t).trim()
}
const linkDePremio = (linha) => [...linha.matchAll(RE_LINK)].some((m) => /award|prize|globe|emmy|bafta|oscar|academy/i.test(m[1]))

/*
 * A página de uma cerimônia (Oscar, Globo, BAFTA, Emmy) → [{ chave, indicados: [{ obra, nome, pessoa, venceu }] }].
 * A categoria vem do link do cabeçalho de cada célula ({{Award category|…}}); nas tabelas antigas,
 * a linha de cabeçalhos ("!") traz as categorias das células seguintes, na ordem — às vezes sem
 * link, com o grupo numa linha de cima ("Best Motion Picture" + "Drama").
 * Vencedor: em negrito, com a adaga (‡), ou o "*" de cima quando os outros estão em "**".
 */
export function lerCerimonia(texto, premio) {
  const porChave = new Map()
  let atual = null
  let fila = []
  let grupo = ''
  let naCabeca = false
  const abrir = (cat) => {
    atual = cat || null
    if (atual && !porChave.has(atual.chave)) porChave.set(atual.chave, [])
  }
  const categoriasDaLinha = (linha) => [...linha.matchAll(RE_LINK)].map((m) => categoriaDoLink(premio, m[1], m[2])).filter(Boolean)
  const juntar = (linha, nivel) => {
    const ind = lerIndicado(linha.replace(/^\*+/, ''), { pessoa: atual.tipo === 'pessoa' })
    if (ind) porChave.get(atual.chave).push({ ...ind, nivel, negrito: ehVencedor(linha) })
  }
  for (const bruta of String(texto || '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const linha = bruta.trim()
    if (!linha) continue
    if (linha.startsWith('*')) {
      if (atual) juntar(linha, /^\*+/.exec(linha)[0].length)
      continue
    }
    if (/^==/.test(linha) || /^\{\||^\|\}/.test(linha)) { atual = null; fila = []; grupo = ''; naCabeca = false; continue }
    if (/^\|-/.test(linha)) continue
    if (linha.startsWith('!')) {
      if (!naCabeca) fila = []
      naCabeca = true
      atual = null
      for (const parte of linha.slice(1).split('!!')) {
        const nome = textoDoCabecalho(parte)
        const propria = categoriasDaLinha(parte)[0] || categoriaDoLink(premio, nome, nome)
        // colspan: o grupo das colunas de baixo ("Best Motion Picture"), ou uma categoria da largura da tabela
        if (/colspan/i.test(parte) && !propria) { grupo = nome; continue }
        fila.push(propria || (grupo ? categoriaDoLink(premio, `${grupo} - ${nome}`, `${grupo} - ${nome}`) : null))
      }
      continue
    }
    if (linha.startsWith('|')) naCabeca = false
    const cabecalho = /Award category|^\||^<div|^\{\{/.test(linha) || (/^'''/.test(linha) && linkDePremio(linha))
    const cats = cabecalho ? categoriasDaLinha(linha) : []
    if (cats.length) { abrir(cats[0]); continue }
    if (linha.startsWith('|')) { abrir(fila.length ? fila.shift() : null); continue }
    // cabeçalho de categoria que não está na lista: a lista dele fica de fora
    if (cabecalho && /\[\[/.test(linha) && /Award category|^'''|^<div/.test(linha)) { atual = null; continue }
    // o vencedor em negrito fora da lista ("'''''[[Filme]]'''''" e os indicados em "*", no Globo antigo)
    if (/^'''/.test(linha) && atual) { juntar(linha, 0); continue }
    if (cabecalho || /^(<|\[\[(File|Image):)/.test(linha)) continue // enfeites entre o cabeçalho e a lista
    atual = null // texto corrido: acabou a lista
  }
  return [...porChave.entries()].map(([chave, linhas]) => {
    const minimo = Math.min(...linhas.map((l) => l.nivel))
    const temSub = linhas.some((l) => l.nivel > minimo)
    const indicados = linhas.map(({ obra, nome, pessoa, nivel, negrito }) => ({ obra, nome, pessoa, venceu: negrito || (temSub && nivel === minimo && minimo > 0) }))
    return { chave, indicados: semRepetidos(indicados) }
  }).filter((c) => c.indicados.length)
}

const semRepetidos = (lista) => {
  const vistos = new Set()
  return lista.filter((i) => {
    const k = `${i.obra || i.nome}|${i.pessoa || ''}`
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
}

/* as seções de nível 2 (== Título ==) e, dentro, as de nível 3 → [{ titulo, nivel, texto }] */
function secoes(texto) {
  const lista = []
  let atual = { titulo: '', nivel: 1, texto: '' }
  for (const linha of String(texto || '').split('\n')) {
    const m = /^(={2,4})\s*(.*?)\s*\1\s*$/.exec(linha.trim())
    if (m) {
      lista.push(atual)
      atual = { titulo: m[2].replace(/'{2,}/g, ''), nivel: m[1].length, texto: '' }
      continue
    }
    atual.texto += `${linha}\n`
  }
  lista.push(atual)
  return lista
}

/* o trecho de uma seção de nível 2 cujo título bate com `re`, com as subseções */
function blocoDe(lista, re) {
  const i = lista.findIndex((s) => s.nivel === 2 && re.test(s.titulo))
  if (i < 0) return []
  const fim = lista.findIndex((s, j) => j > i && s.nivel <= 2)
  return lista.slice(i, fim < 0 ? lista.length : fim)
}

const FORA_DA_COMPETICAO = /short|out of|orizzonti|horizons|un certain|perspectiv|encounters|special|cin[eé]fondation|premiere|classics|panorama|forum|generation|midnight|gala|screening|jury|series|immersive|spotlight|week|fortnight/i

/*
 * A página de um festival → as mesmas categorias da cerimônia. O prêmio maior (Palma, Leão,
 * Urso) traz os filmes da competição como concorrentes; os outros prêmios, só quem ganhou.
 */
export function lerFestival(texto, premio) {
  const lista = secoes(String(texto || '').replace(/<!--[\s\S]*?-->/g, ''))
  const porChave = new Map()
  const juntar = (cat, ind) => {
    if (!porChave.has(cat.chave)) porChave.set(cat.chave, [])
    porChave.get(cat.chave).push(ind)
  }

  // os prêmios: a seção inteira (as regras das categorias são exatas: os prêmios das mostras paralelas não batem)
  const daCompeticao = blocoDe(lista, /award|prize|winner/i)
  let premioAtual = null
  for (const s of daCompeticao) {
    for (const bruta of s.texto.split('\n')) {
      const linha = bruta.trim()
      if (!linha.startsWith('*')) continue
      const nivel = /^\*+/.exec(linha)[0].length
      // "''[[Palme d'Or]]'': …": o prêmio às vezes vem em itálico
      const corpo = limparLinha(linha.replace(/^\*+/, '')).replace(/'''/g, '').replace(/^''(\[\[[^\]]+\]\])''/, '$1')
      const m = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]\s*(?:\([^)]*\))?\s*[:–-]?\s*(.*)$/.exec(corpo)
      const cat = m ? categoriaDoLink(premio, m[1]) : null
      if (cat) {
        premioAtual = cat
        const ind = m[2] ? lerIndicado(m[2], { pessoa: cat.tipo === 'pessoa' }) : null
        if (ind) juntar(cat, { ...ind, venceu: true })
        continue
      }
      if (nivel > 1 && premioAtual) {
        const ind = lerIndicado(corpo, { pessoa: premioAtual.tipo === 'pessoa' })
        if (ind) juntar(premioAtual, { ...ind, venceu: true })
        continue
      }
      premioAtual = null
    }
  }

  // os concorrentes ao prêmio maior: a competição principal da seleção oficial
  const selecao = blocoDe(lista, /selection|sections?$|line-?up|films|programme|program/i)
  const competicao = selecao.find((s) => s.nivel >= 3 && /competition|venezia \d+|concorso/i.test(s.titulo) && !FORA_DA_COMPETICAO.test(s.titulo.replace(/(main|in|official) competition/i, '')))
    || (selecao.length === 1 ? selecao[0] : null)
  const maior = categoriaDe(premio, premio.maior)
  if (competicao && maior) {
    const vencedores = new Set((porChave.get(maior.chave) || []).map((i) => i.obra || i.nome))
    const blocos = competicao.texto.split(/\n\|-|\n(?=\*)/)
    const concorrentes = []
    for (const b of blocos) {
      if (!/''/.test(b)) continue
      const ind = lerIndicado(b.split('\n').filter((l) => !/^\s*!/.test(l)).join(' '))
      // a legenda da tabela ("''[[Palme d'Or]]'' winner") não é filme
      if (ind && ind.obra && categoriaDoLink(premio, ind.obra)) continue
      if (ind) concorrentes.push({ ...ind, pessoa: null, venceu: vencedores.has(ind.obra || ind.nome) })
    }
    if (concorrentes.length >= 3) {
      const juntos = [...concorrentes.filter((c) => c.venceu), ...concorrentes.filter((c) => !c.venceu)]
      // vencedor que não estava na tabela (nome diferente): entra também
      for (const v of porChave.get(maior.chave) || []) if (!juntos.some((c) => (c.obra || c.nome) === (v.obra || v.nome))) juntos.unshift(v)
      porChave.set(maior.chave, juntos)
    }
  }

  return premio.categorias
    .filter((c) => porChave.has(c.chave))
    .map((c) => ({ chave: c.chave, indicados: semRepetidos(porChave.get(c.chave)) }))
}

/*
 * A página de uma edição → as categorias, na ordem da lista da premiação. Indicado com o título
 * sem link ("Inga Ibsdotter Lilleaas – ''Sentimental Value''") ganha a obra de outro indicado com
 * o mesmo nome na mesma edição.
 */
export function lerEdicao(texto, premio) {
  const lidas = premio.festival ? lerFestival(texto, premio) : lerCerimonia(texto, premio)
  const ordem = new Map(premio.categorias.map((c, i) => [c.chave, i]))
  const porNome = new Map()
  for (const c of lidas) for (const i of c.indicados) if (i.obra && !porNome.has(i.nome)) porNome.set(i.nome, i.obra)
  for (const c of lidas) for (const i of c.indicados) if (!i.obra && porNome.has(i.nome)) i.obra = porNome.get(i.nome)
  return lidas.sort((a, b) => ordem.get(a.chave) - ordem.get(b.chave))
}

/* os títulos de página (Wikipédia) de todas as obras da edição, sem repetir */
export const obrasDaEdicao = (categorias = []) => [...new Set(categorias.flatMap((c) => c.indicados.map((i) => i.obra).filter(Boolean)))]

/* ─── o que o app recebe ───────────────────────────────────────────────────── */

/*
 * A edição pronta para o app: { premio, ano, numero, categorias: [{ chave, indicados: [{ o, p?, v? }] }], obras }.
 * `o` é a posição em `obras` (cada obra uma vez só, com o que veio do TMDB: chave, titulo, poster,
 * provedores…); `p` a pessoa; `v` = venceu. Obra sem TMDB fica só com o nome.
 *   tmdbDe(obraWiki, midia) → { chave, tipo, id, titulo, … } | null
 */
export function montarEdicao({ premio, ano, categorias, pagina = '' }, tmdbDe, em = Date.now(), fotoDe = () => null) {
  const obras = []
  const posicao = new Map()
  const lugar = (ind, midia) => {
    const achada = ind.obra ? tmdbDe(ind.obra, midia) : null
    const chave = achada?.chave || `nome:${ind.nome}`
    if (!posicao.has(chave)) {
      posicao.set(chave, obras.length)
      obras.push(achada || { titulo: ind.nome })
    }
    return posicao.get(chave)
  }
  return {
    premio: premio.id,
    ano,
    numero: premio.numero(ano),
    fonte: pagina ? `https://en.wikipedia.org/wiki/${encodeURIComponent(pagina.replace(/ /g, '_'))}` : null,
    em,
    categorias: categorias.map((c) => {
      const cat = categoriaDe(premio, c.chave)
      return {
        chave: c.chave,
        indicados: c.indicados.map((i) => {
          const foto = cat?.tipo === 'pessoa' && i.pessoa && i.obra ? fotoDe(i.obra, i.pessoa) : null
          return { o: lugar(i, cat?.midia || 'filme'), ...(i.pessoa ? { p: i.pessoa } : {}), ...(foto ? { f: foto } : {}), ...(i.venceu ? { v: 1 } : {}) }
        }),
      }
    }),
    obras,
  }
}

/*
 * A obra como vai no JSON da edição, da resposta do TMDB (`movie|tv/{id}` com watch/providers):
 * { chave, tipo, id, titulo, original?, ano, poster, onde: [{ id, nome, logo }] } — `onde`, até
 * 4 streamings do Brasil (assinatura, grátis ou com anúncios).
 */
export function obraDoTmdb(d, tipo) {
  if (!d?.id) return null
  const serie = tipo === 'serie'
  const titulo = (serie ? d.name : d.title) || (serie ? d.original_name : d.original_title) || ''
  const original = serie ? d.original_name : d.original_title
  const data = serie ? d.first_air_date : d.release_date
  const br = d['watch/providers']?.results?.BR || {}
  const vistos = new Set()
  const onde = [...(br.flatrate || []), ...(br.free || []), ...(br.ads || [])]
    .filter((p) => p?.provider_id && p.logo_path && !vistos.has(p.provider_id) && vistos.add(p.provider_id))
    .slice(0, 4)
    .map((p) => ({ id: p.provider_id, nome: p.provider_name, logo: p.logo_path }))
  return {
    chave: `${tipo}:${d.id}`,
    tipo,
    id: d.id,
    titulo,
    ...(original && original !== titulo ? { original } : {}),
    ano: data ? data.slice(0, 4) : null,
    poster: d.poster_path || null,
    onde,
  }
}

/*
 * A foto (profile_path do TMDB) de quem foi indicado por atuação ou direção, no elenco/equipe
 * que já vem na resposta da obra (append_to_response=credits; aggregate_credits na série):
 * nenhuma consulta a mais. Pelo nome, sem acento e pontuação; dupla ("Daniel Kwan, Daniel
 * Scheinert") vale a foto do primeiro. Sem achar → null (o cartão fica com o pôster).
 */
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export function fotoDaPessoa(d, pessoa) {
  if (!d || !pessoa) return null
  const nomes = [pessoa, ...String(pessoa).split(/,|\s+and\s+|\s+&\s+/)].map(semAcento).filter(Boolean)
  const creditos = [d.credits, d.aggregate_credits].filter(Boolean)
  const gente = creditos.flatMap((c) => [...(c.cast || []), ...(c.crew || [])])
  for (const nome of nomes) {
    const achada = gente.find((g) => g?.profile_path && [g.name, g.original_name].some((n) => semAcento(n) === nome))
    if (achada) return achada.profile_path
  }
  return null
}

/*
 * Para a tela: as categorias da edição com as obras no lugar dos números, filtradas
 * ('principais' | 'todas' | a chave de uma categoria). Indicado vencedor primeiro.
 */
export function categoriasParaTela(edicao, premio, filtro = 'principais') {
  if (!edicao?.categorias?.length || !premio) return []
  return edicao.categorias
    .map((c) => ({ ...c, info: categoriaDe(premio, c.chave) }))
    .filter((c) => c.info && (filtro === 'todas' || (filtro === 'principais' ? c.info.principal : c.chave === filtro)))
    .map((c) => ({
      chave: c.chave,
      nome: c.info.nome,
      tipo: c.info.tipo,
      indicados: c.indicados
        .map((i) => ({ obra: edicao.obras[i.o] || null, pessoa: i.p || null, foto: i.f || null, venceu: !!i.v }))
        .filter((i) => i.obra)
        .sort((a, b) => Number(b.venceu) - Number(a.venceu)),
    }))
}

/* quantos dos títulos (sem repetir) a pessoa já viu: { vistos, total } */
export function progressoDosIndicados(categorias = [], visto = () => false) {
  const chaves = new Set(categorias.flatMap((c) => c.indicados.map((i) => i.obra?.chave).filter(Boolean)))
  let vistos = 0
  for (const chave of chaves) if (visto(chave)) vistos += 1
  return { vistos, total: chaves.size }
}
