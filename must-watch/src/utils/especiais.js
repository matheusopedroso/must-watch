/*
 * As páginas especiais (/especial/:slug): uma página temática montada no Admin → Especiais, com
 * texto de abertura, contagem regressiva, a chamada do bolão e seções de títulos e de vozes.
 * Só regra, sem rede. Testes em tests/especiais.test.mjs.
 *
 * No banco (só o admin grava; firestore.rules):
 *   especiais/{slug}  { slug, titulo, subtitulo, texto, tema, publicada, publicarEm, contagem, bolao, fundo,
 *                       naInicio, emDestaque (o título em destaque, com o "por que ver"), secoes[] }
 *                     publicarEm (ms | null): "No ar a partir de" — antes disso, a página continua
 *                     só do admin (as regras do Firestore conferem a hora)
 *   indices/tema      { …o ajuste do tema, especiais: { [temaId]: slug }, destaque, agenda } — a faixa
 *                     do tema na Início leva ao especial do tema, e o especial em destaque ganha o
 *                     painel dele na Início (FaixaEspecialInicio.vue), sem nenhuma leitura a mais:
 *                     stores/tema.js já lê esse índice. `agenda` guarda os agendados ({ especiais:
 *                     { [temaId]: { slug, desde } }, destaque: { …, desde }, paginas: { [slug]:
 *                     { titulo, subtitulo, desde, tema, fundo } } }): na hora, valem sozinhos, sem o
 *                     admin precisar salvar de novo; antes dela, quem abre o link vê o "Em breve"
 *                     (paginas) no lugar do "não encontrado"
 *
 * As seções (dois tipos):
 *   titulos  uma faixa de títulos com duas partes, que ficam juntas (as abas do editor):
 *              à mão       os escolhidos pelo admin, na ordem dele — vêm primeiro
 *              automática  o discover do TMDB pelas palavras-chave (qualquer uma), os gêneros
 *                          (todos), os gêneros de fora (nenhum: o terror e o anime que a palavra
 *                          "christmas" traz), os anos e a ordem; "só dublados" filtra pelo índice
 *                          de obras com dublagem. Completa a faixa depois dos escolhidos
 *            dá para usar só uma das partes ou as duas. Sem título, aparece em grade (a página
 *            que é uma lista só); com título, numa faixa
 *   vozes    dubladores em destaque (o retrato leva à página da pessoa)
 * As seções gravadas antes, 'regra' e 'manual', são lidas como 'titulos'.
 */
import { paraSlug } from './texto.js'
import { OSCAR, anoDoOscar, temaPorId } from './temas.js'
import { chaveDoDia } from './datas.js'

export const MAX_SECOES = 8
export const MAX_TITULOS = 30
export const MAX_VOZES = 20
export const MAX_PALAVRAS = 5
export const MAX_TEXTO = 600
export const MAX_EXCLUIDOS = 50
const CHAVE_TITULO = /^(filme|serie):\d+$/
export const TIPOS_SECAO = [
  { id: 'titulos', rotulo: 'Títulos' },
  { id: 'vozes', rotulo: 'Dubladores' },
]
const TIPOS_ANTIGOS = { regra: 'titulos', manual: 'titulos' }
export const ORDENS = [
  { id: 'popular', rotulo: 'Mais populares' },
  { id: 'nota', rotulo: 'Mais bem avaliados' },
  { id: 'recentes', rotulo: 'Mais recentes' },
]
export const MIDIAS = [
  { id: 'ambos', rotulo: 'Filmes e séries' },
  { id: 'filme', rotulo: 'Só filmes' },
  { id: 'serie', rotulo: 'Só séries' },
]
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ANO_MIN = 1900

/* ─── o endereço ─── */

export const slugValido = (slug) => typeof slug === 'string' && slug.length <= 60 && SLUG.test(slug)
export const slugDoTitulo = (titulo) => paraSlug(titulo).slice(0, 60).replace(/-+$/, '')
export const linkDoEspecial = (origem, slug) => `${origem}/especial/${slug}`

/* ─── o documento ─── */

const texto = (v, max) => String(v ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, max)
const inteiro = (v) => (Number.isInteger(Number(v)) && v !== '' && v != null ? Number(v) : null)
const ano = (v) => {
  const n = inteiro(v)
  return n && n >= ANO_MIN && n <= 2100 ? n : null
}
const lista = (v, max, limpar) => (Array.isArray(v) ? v : []).map(limpar).filter(Boolean).slice(0, max)
const semRepetir = (itens, chave) => itens.filter((x, i) => itens.findIndex((y) => chave(y) === chave(x)) === i)

/* um id para a seção nova (estável entre um salvar e outro: é a chave do v-for) */
export const idDeSecao = (sorteio = Math.random) => `s${Math.floor(sorteio() * 36 ** 6).toString(36).padStart(6, '0')}`

export const regraVazia = () => ({ midia: 'ambos', palavras: [], generos: [], foraGeneros: [], anoDe: null, anoAte: null, ordem: 'popular', soDublados: false, excluir: [] })

export function novaSecao(tipo = 'titulos', id = idDeSecao()) {
  const base = { id, tipo: tipo === 'vozes' ? 'vozes' : 'titulos', titulo: '' }
  return base.tipo === 'vozes' ? { ...base, vozes: [] } : { ...base, titulos: [], regra: regraVazia() }
}

export function novoEspecial() {
  return { slug: '', titulo: '', subtitulo: '', texto: '', tema: null, publicada: false, contagem: null, bolao: false, fundo: null, secoes: [novaSecao('titulos')] }
}

/*
 * A data da contagem que já passou vai para o mesmo dia e hora do ano seguinte (o de depois, se
 * ainda não bastar). → { ate, de, para } (os anos: de 2026 para 2027) | null (sem data ou futura)
 */
export function contagemAdiante(ate, agora = Date.now()) {
  if (!ate || Number.isNaN(Date.parse(ate)) || Date.parse(ate) > agora) return null
  const campo = campoDeBrasilia(ate) // AAAA-MM-DDTHH:MM, no horário de Brasília
  const de = Number(campo.slice(0, 4))
  for (let para = de + 1; para <= de + 10; para++) {
    const bissexto = (para % 4 === 0 && para % 100 !== 0) || para % 400 === 0
    const dia = campo.slice(5, 10) === '02-29' && !bissexto ? '02-28' : campo.slice(5, 10)
    const iso = isoDeBrasilia(`${para}-${dia}${campo.slice(10)}`)
    if (Date.parse(iso) > agora) return { ate: iso, de, para }
  }
  return null
}

/*
 * A cópia de um especial para montar outro parecido (o Halloween do ano que vem): tudo igual, mas
 * como rascunho novo — fora do ar, sem o destaque na Início (não tira o lugar do original) e com
 * seções de id novo. A contagem que já passou vai para o ano seguinte (contagemAdiante); com
 * ela, o ano no nome e no endereço acompanha ("Halloween 2026" → "Halloween 2027"). Sem ano no
 * nome, "(cópia)" no nome e um endereço livre (…-copia, …-copia-2).
 */
export function copiaDoEspecial(e = {}, ocupados = [], sorteio = Math.random, agora = Date.now()) {
  const usados = new Set(ocupados)
  const adiante = contagemAdiante(e.contagem?.ate, agora)
  const trocarAno = (t) => (adiante ? String(t).replace(new RegExp(`(^|[^0-9])${adiante.de}(?![0-9])`, 'g'), `$1${adiante.para}`) : String(t))
  const nome = String(e.titulo || '').trim()
  const nomeNovo = trocarAno(nome)
  const anoNoNome = nomeNovo !== nome
  const base = trocarAno(e.slug || slugDoTitulo(e.titulo || '') || 'especial')
  let slug = anoNoNome && slugValido(base) && !usados.has(base) ? base : ''
  for (let n = 1; !slug || usados.has(slug); n++) {
    const fim = n === 1 ? '-copia' : `-copia-${n}`
    slug = `${base.slice(0, 60 - fim.length).replace(/-+$/, '')}${fim}`
  }
  const copia = {
    ...structuredClone({ ...e, criadoEm: null, atualizadoEm: null }),
    slug,
    titulo: anoNoNome ? nomeNovo.slice(0, 80) : nome ? `${nome.slice(0, 72)} (cópia)` : '',
    publicada: false,
    publicarEm: null,
    naInicio: null,
    secoes: (e.secoes || []).map((s) => ({ ...structuredClone(s), id: idDeSecao(sorteio) })),
  }
  if (adiante) copia.contagem = { ...copia.contagem, ate: adiante.ate }
  delete copia.criadoEm
  delete copia.atualizadoEm
  return copia
}

/*
 * As seções recolhidas no editor, lembradas no aparelho (composables/useSecoesRecolhidas.js):
 * { [slug]: [ids] }, o especial mexido por último no fim; sem nenhuma recolhida, ele sai; só os
 * `max` mais recentes ficam. → o objeto novo
 */
export function lembrarRecolhidas(tudo = {}, slug, ids = [], max = 20) {
  const resto = Object.entries(tudo || {}).filter(([s, v]) => s !== slug && Array.isArray(v) && v.length)
  const novas = ids.length ? [...resto, [slug, [...new Set(ids)]]] : resto
  return Object.fromEntries(novas.slice(-max))
}

/* um título da seção à mão, só com o que o cartão precisa (a mídia normalizada do TMDB) */
export function itemManual(m) {
  if (!m?.chave || !m.tipo || !m.id) return null
  return { chave: String(m.chave), tipo: m.tipo === 'serie' ? 'serie' : 'filme', id: Number(m.id) || m.id, titulo: texto(m.titulo, 120), poster: m.poster || null, fundo: m.fundo || null, ano: m.ano ? String(m.ano).slice(0, 4) : '' }
}
/*
 * Os títulos à mão com os novos no fim (uma franquia inteira, ou um só): sem repetir e até o
 * limite. → a lista nova (a de antes, se nada entrou)
 */
export function adicionarTitulos(atuais = [], novos = [], maximo = MAX_TITULOS) {
  const lista = [...atuais]
  const chaves = new Set(lista.map((t) => t.chave))
  for (const m of Array.isArray(novos) ? novos : [novos]) {
    if (lista.length >= maximo) break
    const item = itemManual(m)
    if (item && !chaves.has(item.chave)) {
      lista.push(item)
      chaves.add(item.chave)
    }
  }
  return lista
}

/* uma voz da seção de dubladores; `resumo` é a linha de baixo do retrato ("Woody em Toy Story") */
export function itemVoz(v) {
  if (!v?.id || !v.nome) return null
  const resumo = texto(v.resumo, 80)
  return { id: String(v.id), nome: texto(v.nome, 80), foto: v.foto || null, ...(resumo ? { resumo } : {}) }
}

/*
 * As vozes de um título, para escolher na seção de dubladores: as linhas de
 * utils/cartaoDivulgacao.js → elencosDoTitulo (uma versão) viram vozes com o personagem no resumo.
 * Uma voz que dubla dois personagens aparece uma vez (o primeiro).
 */
export function vozesDoElenco(linhas = [], titulo = '') {
  const vozes = linhas
    .filter((l) => l?.pessoaId && l.dublador)
    .map((l) => itemVoz({ id: l.pessoaId, nome: l.dublador, foto: l.foto, resumo: [l.personagem, titulo].filter(Boolean).join(' em ') }))
  return semRepetir(vozes.filter(Boolean), (v) => v.id)
}
const palavra = (p) => (p && Number(p.id) > 0 ? { id: Number(p.id), nome: texto(p.nome, 60) } : null)

const generosDe = (v) => [...new Set(lista(v, 4, (g) => (Number(g) > 0 ? Number(g) : null)))]

function limparRegra(r = {}) {
  const anoDe = ano(r.anoDe)
  const anoAte = ano(r.anoAte)
  const generos = generosDe(r.generos)
  return {
    midia: MIDIAS.some((m) => m.id === r.midia) ? r.midia : 'ambos',
    palavras: semRepetir(lista(r.palavras, MAX_PALAVRAS, palavra), (p) => p.id),
    generos,
    foraGeneros: generosDe(r.foraGeneros).filter((g) => !generos.includes(g)),
    anoDe: anoDe && anoAte && anoDe > anoAte ? anoAte : anoDe,
    anoAte: anoDe && anoAte && anoDe > anoAte ? anoDe : anoAte,
    ordem: ORDENS.some((o) => o.id === r.ordem) ? r.ordem : 'popular',
    soDublados: Boolean(r.soDublados),
    // os que o admin tirou da automática (a chave do título): não voltam mesmo que o TMDB traga
    excluir: [...new Set(lista(r.excluir, MAX_EXCLUIDOS, (c) => (CHAVE_TITULO.test(String(c)) ? String(c) : null)))],
  }
}

export function limparSecao(s) {
  const tipo = TIPOS_ANTIGOS[s?.tipo] || s?.tipo
  if (!TIPOS_SECAO.some((t) => t.id === tipo)) return null
  const base = { id: /^s[a-z0-9]{6}$/.test(s.id) ? s.id : idDeSecao(), tipo, titulo: texto(s.titulo, 80) }
  if (tipo === 'vozes') return { ...base, vozes: semRepetir(lista(s.vozes, MAX_VOZES, itemVoz), (v) => v.id) }
  return { ...base, titulos: semRepetir(lista(s.titulos, MAX_TITULOS, itemManual), (t) => t.chave), regra: limparRegra(s.regra) }
}

/* a contagem: { rotulo, ate } com a data e a hora (ISO) — sem data válida, sem contagem */
function limparContagem(c) {
  if (!c?.ate || Number.isNaN(Date.parse(c.ate))) return null
  const hoje = texto(c.hoje, 80)
  return { rotulo: texto(c.rotulo, 60) || 'Faltam', ate: String(c.ate), ...(hoje ? { hoje } : {}) }
}

/* em destaque na Início: { ate } (o último dia, inclusive; null = até desligar) | null (não) */
const DIA = /^\d{4}-\d{2}-\d{2}$/
/* o título em destaque na página: o título (como os à mão) e o "por que ver" do admin (opcional) */
export const MAX_TEXTO_DESTAQUE = 240
function limparEmDestaque(d) {
  const item = itemManual(d)
  if (!item) return null
  const porQue = texto(d.texto, MAX_TEXTO_DESTAQUE)
  return porQue ? { ...item, texto: porQue } : item
}

function limparNaInicio(n) {
  if (!n || typeof n !== 'object') return null
  return { ate: DIA.test(n.ate || '') ? n.ate : null }
}

/* "No ar a partir de": um instante em ms (ou null) */
const limparMomento = (v) => (Number.isInteger(v) && v > 0 ? v : null)

/* rascunho | agendado (no ar, mas a hora ainda não chegou) | no-ar */
export function situacaoDoEspecial(e, agora = Date.now()) {
  if (!e?.publicada) return 'rascunho'
  return limparMomento(e.publicarEm) > agora ? 'agendado' : 'no-ar'
}
export const estaNoAr = (e, agora = Date.now()) => situacaoDoEspecial(e, agora) === 'no-ar'

/* o filtro da lista do Admin: as situações que existem nela, com quantos de cada (na ordem fixa) */
export const SITUACOES = [
  { id: 'no-ar', rotulo: 'No ar' },
  { id: 'agendado', rotulo: 'Agendados' },
  { id: 'rascunho', rotulo: 'Rascunhos' },
]
export function contarSituacoes(especiais = [], agora = Date.now()) {
  const contagem = {}
  for (const e of especiais) {
    const s = situacaoDoEspecial(e, agora)
    contagem[s] = (contagem[s] || 0) + 1
  }
  return SITUACOES.filter((s) => contagem[s.id]).map((s) => ({ ...s, total: contagem[s.id] }))
}

/* o que vai para o banco: cada campo no formato e no tamanho certos */
export function limparEspecial(e = {}) {
  return {
    slug: slugValido(e.slug) ? e.slug : slugDoTitulo(e.titulo || ''),
    titulo: texto(e.titulo, 80),
    subtitulo: texto(e.subtitulo, 140),
    texto: String(e.texto ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXTO),
    tema: temaPorId(e.tema) ? e.tema : null,
    publicada: Boolean(e.publicada),
    publicarEm: limparMomento(e.publicarEm),
    contagem: limparContagem(e.contagem),
    bolao: Boolean(e.bolao),
    fundo: typeof e.fundo === 'string' && e.fundo.startsWith('/') ? e.fundo : null,
    naInicio: limparNaInicio(e.naInicio),
    emDestaque: limparEmDestaque(e.emDestaque),
    secoes: lista(e.secoes, MAX_SECOES, limparSecao),
  }
}

/* a parte automática tem filtro? (sem nenhum, traria o TMDB inteiro: fica desligada) */
export const regraTemFiltro = (r) => Boolean(r && (r.palavras?.length || r.generos?.length))

/* uma seção com algo para mostrar */
export function secaoTemConteudo(s) {
  if (s?.tipo === 'vozes') return s.vozes?.length > 0
  return s?.titulos?.length > 0 || regraTemFiltro(s?.regra)
}

/*
 * A faixa de uma seção de títulos: os escolhidos à mão primeiro e, depois, os da automática que
 * ainda não estão — até `maximo` (ou todos os escolhidos, se forem mais).
 */
export function juntarDaSecao(manuais = [], automaticos = [], maximo = 20, excluir = []) {
  const fora = new Set([...manuais.map((t) => t.chave), ...excluir])
  const extras = automaticos.filter((m) => !fora.has(m.chave))
  return [...manuais, ...extras].slice(0, Math.max(maximo, manuais.length))
}

/* a cena do topo: a escolhida, ou a do primeiro título escolhido à mão que tiver uma */
export const fundoDoEspecial = (e) => e?.fundo || (e?.secoes || []).flatMap((s) => s?.titulos || []).find((t) => t?.fundo)?.fundo || null

/*
 * As cenas para o topo da página: as dos títulos escolhidos à mão e as da automática que já
 * vieram, sem repetir título. → [{ chave, tipo, id, titulo, fundo }]
 */
export function cenasDoEspecial(secoes = [], automaticos = []) {
  const titulos = [...secoes.flatMap((s) => s?.titulos || []), ...automaticos]
  return semRepetir(titulos.filter((t) => t?.chave && t.fundo), (t) => t.chave)
    .map((t) => ({ chave: t.chave, tipo: t.tipo, id: t.id, titulo: t.titulo, fundo: t.fundo }))
}

/* o que impede salvar (vazio = pode) */
export function errosDoEspecial(e) {
  const erros = []
  if (!e?.titulo?.trim()) erros.push('Dê um título à página.')
  if (!slugValido(e?.slug)) erros.push('O endereço só pode ter letras minúsculas, números e hífen.')
  if (!(e?.secoes || []).some(secaoTemConteudo)) erros.push('Monte ao menos uma seção com títulos, vozes ou um filtro.')
  return erros
}

/*
 * O título da seção é opcional. Sem ele, uma seção de títulos vira uma GRADE com todos (a página
 * que é uma lista só: "Slashers dos anos 80"); com ele, uma faixa. Dubladores sem título ganham
 * o rótulo padrão.
 */
export const secaoEmGrade = (s) => s?.tipo !== 'vozes' && !String(s?.titulo || '').trim()
/* quantos títulos uma seção mostra: a faixa até 20; a grade (a página que é uma lista), até 40 */
export const MAXIMO_DA_FAIXA = 20
export const maximoDaSecao = (s) => (secaoEmGrade(s) ? MAXIMO_DA_FAIXA * 2 : MAXIMO_DA_FAIXA)

/*
 * Os títulos que a página mostra, sem repetir (o progresso "você viu 4 de 12"): em cada seção de
 * títulos, os escolhidos à mão e a automática completando, até o máximo dela.
 *   automaticos: { idDaSecao: [mídias] } (composables/useAutomaticosDoEspecial.js → porSecao)
 *   temDublagem: (mídia) → bool, o índice de obras dubladas (para as seções com "só dublados")
 */
export function titulosDoEspecial(secoes = [], automaticos = {}, temDublagem = null) {
  // "só dublados": a automática da seção só com os dublados (sem o índice ainda, nenhum), como a seção mostra
  const daRegra = (s) => {
    const lista = automaticos[s.id] || []
    if (!s.regra?.soDublados) return lista
    return temDublagem ? lista.filter(temDublagem) : []
  }
  const todos = secoes
    .filter((s) => s && s.tipo !== 'vozes')
    .flatMap((s) => juntarDaSecao(s.titulos || [], daRegra(s), maximoDaSecao(s), s.regra?.excluir || []))
  return semRepetir(todos.filter((t) => t?.chave), (t) => t.chave)
}

/*
 * Os títulos da página que um dublador dublou (o retrato da seção de vozes): as obras dele
 * (dubladores/{id}) que estão entre os títulos da página, na ordem da página.
 */
export function obrasNaPagina(obras = [], titulosDaPagina = []) {
  const dele = new Map((obras || []).filter((o) => o?.chave).map((o) => [o.chave, o]))
  return titulosDaPagina.filter((t) => dele.has(t.chave)).map((t) => ({ ...t, ...dele.get(t.chave) }))
}

/* { total, vistos, pct } — `jaViu(chave)` é o histórico da pessoa */
export function progressoDoEspecial(titulos = [], jaViu = () => false) {
  const total = titulos.length
  const vistos = titulos.filter((t) => jaViu(t.chave)).length
  return { total, vistos, pct: total ? Math.round((vistos / total) * 100) : 0 }
}
export const TITULO_VOZES = 'Vozes em destaque'
export const tituloDaSecao = (s) => String(s?.titulo || '').trim() || (s?.tipo === 'vozes' ? TITULO_VOZES : '')

/* ─── a seção automática no TMDB ─── */

/* os gêneros de filme que têm par nas séries (o TMDB usa outros ids lá); os sem par saem */
const GENERO_DA_SERIE = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768, 16: 16, 35: 35, 80: 80, 99: 99, 18: 18, 10751: 10751, 9648: 9648, 37: 37 }

/* em que tipos a regra procura: série só quando os gêneros escolhidos existem lá */
export function tiposDaRegra(regra = {}) {
  const tipos = regra.midia === 'filme' ? ['filme'] : regra.midia === 'serie' ? ['serie'] : ['filme', 'serie']
  const generos = regra.generos || []
  return tipos.filter((t) => t === 'filme' || !generos.length || generos.every((g) => GENERO_DA_SERIE[g]))
}

/* os parâmetros do discover para um tipo */
export function paramsDaRegra(regra = {}, tipo = 'filme', hoje = new Date().toISOString().slice(0, 10)) {
  const serie = tipo === 'serie'
  const data = serie ? 'first_air_date' : 'primary_release_date'
  const params = { sort_by: 'popularity.desc', 'vote_count.gte': serie ? 20 : 100 }
  if (regra.palavras?.length) params.with_keywords = regra.palavras.map((p) => p.id).join('|')
  const doTipo = (ids = []) => [...new Set(ids.map((g) => (serie ? GENERO_DA_SERIE[g] : g)).filter(Boolean))]
  const generos = doTipo(regra.generos)
  if (generos.length) params.with_genres = generos.join(',')
  // de fora: nas séries, o par de cada um (ação e aventura das séries sai com "ação" ou "aventura")
  const fora = doTipo(regra.foraGeneros)
  if (fora.length) params.without_genres = fora.join(',')
  if (regra.anoDe) params[`${data}.gte`] = `${regra.anoDe}-01-01`
  if (regra.anoAte) params[`${data}.lte`] = `${regra.anoAte}-12-31`
  if (regra.ordem === 'nota') {
    params.sort_by = 'vote_average.desc'
    params['vote_count.gte'] = serie ? 100 : 300
  }
  if (regra.ordem === 'recentes') {
    params.sort_by = `${data}.desc`
    if (!regra.anoAte || `${regra.anoAte}-12-31` > hoje) params[`${data}.lte`] = hoje
  }
  return params
}

/* os dois tipos juntos: um de cada, na ordem de cada um */
export function juntarTipos(...listas) {
  const saida = []
  const maior = Math.max(0, ...listas.map((l) => l.length))
  for (let i = 0; i < maior; i += 1) for (const l of listas) if (l[i]) saida.push(l[i])
  return saida
}

/* ─── a contagem regressiva ─── */

/* → { dias, horas, minutos, acabou } */
export function contagemRegressiva(ate, agora = Date.now()) {
  const fim = Date.parse(ate)
  if (Number.isNaN(fim) || agora >= fim) return { dias: 0, horas: 0, minutos: 0, acabou: true }
  const min = Math.ceil((fim - agora) / 60000)
  return { dias: Math.floor(min / 1440), horas: Math.floor((min % 1440) / 60), minutos: min % 60, acabou: false }
}

/*
 * Em que ponto a contagem está: 'antes' (contando), 'agora' (chegou: nas 24 h seguintes a contagem
 * vira o aviso "É hoje!") ou 'depois' (passou: some). Data inválida: 'depois'.
 */
export const DURACAO_DO_EVENTO_MS = 24 * 3600 * 1000
export function momentoDaContagem(ate, agora = Date.now()) {
  const fim = Date.parse(ate)
  if (Number.isNaN(fim)) return 'depois'
  if (agora < fim) return 'antes'
  return agora < fim + DURACAO_DO_EVENTO_MS ? 'agora' : 'depois'
}

/* o campo datetime-local ("2026-12-24T20:00") ↔ o ISO no horário de Brasília, que vale em qualquer fuso */
export const isoDeBrasilia = (local) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local || '') ? `${local}:00-03:00` : null)
export function campoDeBrasilia(iso) {
  const ms = Date.parse(iso || '')
  if (Number.isNaN(ms)) return ''
  return new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 16)
}

/*
 * A data que a contagem de cada tema costuma usar (o botão "Usar a data do tema"), a próxima que
 * ainda não passou: Halloween 31/10 0h, Natal 24/12 20h (a ceia), Oscar a hora da cerimônia.
 * → { rotulo, ate } | null
 */
export function contagemDoTema(temaId, agora = Date.now()) {
  const ano = Number(new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 4))
  const proxima = (dia, rotulo) => {
    const desteAno = `${ano}-${dia}-03:00`
    return { rotulo, ate: Date.parse(desteAno) > agora ? desteAno : `${ano + 1}-${dia}-03:00` }
  }
  if (temaId === 'halloween') return proxima('10-31T00:00:00', 'Faltam para o Halloween')
  if (temaId === 'natal') return proxima('12-24T20:00:00', 'Faltam para o Natal')
  if (temaId === 'oscar') {
    const edicao = OSCAR[anoDoOscar(agora)]
    return edicao && Date.parse(edicao.cerimonia) > agora ? { rotulo: 'Faltam para o Oscar', ate: edicao.cerimonia } : null
  }
  return null
}

/* ─── o tema ─── */

/*
 * As cores do tema só nesta página (sem mexer no resto do app): as variáveis do destaque e da luz.
 * O elemento leva também a classe .destaque-local (base/_variaveis.scss), que recalcula ali as que
 * derivam delas (--gold, o degradê dos botões).
 */
export function estiloDoTema(temaId) {
  const tema = temaPorId(temaId)
  if (!tema) return {}
  const { destaque } = tema
  return {
    '--gold-h': `${destaque.h}`,
    '--gold-s': `${destaque.s}%`,
    '--gold-l': `${destaque.l}%`,
    '--gold-rgb': destaque.rgb,
    '--sobre-destaque': destaque.sobre,
    '--luz-2-rgb': tema.luz,
  }
}

const maisRecentes = (especiais) => [...especiais].sort((a, b) => Number(b.atualizadoEm || 0) - Number(a.atualizadoEm || 0))
/* os agendados, o que entra no ar primeiro na frente */
const agendadosEmOrdem = (especiais, agora) => especiais
  .filter((e) => situacaoDoEspecial(e, agora) === 'agendado')
  .sort((a, b) => a.publicarEm - b.publicarEm)

/*
 * O mapa tema → especial que vai em indices/tema: para cada tema, o especial no ar mais recente
 * com ele. → { halloween: 'noite-de-terror', … }
 */
export function mapaDeEspeciais(especiais = [], agora = Date.now()) {
  const mapa = {}
  for (const e of maisRecentes(especiais)) if (estaNoAr(e, agora) && e.tema && slugValido(e.slug) && !mapa[e.tema]) mapa[e.tema] = e.slug
  return mapa
}

/* o painel da Início de um especial (o título, o tema e a primeira seção de títulos com algo), se ele tiver */
function painelDaInicio(e, dia) {
  if (!e.naInicio || !slugValido(e.slug)) return null
  if (e.naInicio.ate && e.naInicio.ate < dia) return null
  const secao = (e.secoes || []).map(limparSecao).find((s) => s && s.tipo !== 'vozes' && secaoTemConteudo(s))
  if (!secao) return null
  return { slug: e.slug, titulo: e.titulo, subtitulo: e.subtitulo || '', tema: temaPorId(e.tema) ? e.tema : null, ate: e.naInicio.ate || null, secao }
}

/*
 * O especial em destaque na Início (o que vai em indices/tema → destaque): o no ar mais recente
 * com "Destacar na Início" valendo hoje e uma seção de títulos com algo — leva o título, o tema e
 * essa seção (a primeira de títulos), para o painel montar a faixa sem ler a página. → objeto | null
 */
export function destaqueDosEspeciais(especiais = [], agora = Date.now()) {
  const hoje = chaveDoDia(agora)
  for (const e of maisRecentes(especiais)) {
    const painel = estaNoAr(e, agora) ? painelDaInicio(e, hoje) : null
    if (painel) return painel
  }
  return null
}

/*
 * Os agendados, para indices/tema → agenda: por tema, o que entra no ar primeiro; o primeiro
 * agendado com "Destacar na Início"; e o "Em breve" de cada um (o nome, a hora, o tema e a cena,
 * para quem abre o link antes da hora). Cada um com `desde` (a hora em que entra no ar).
 * → { especiais: { [temaId]: { slug, desde } }, destaque: { …painel, desde } | null, paginas: { [slug]: { … } } }
 */
export function agendaDosEspeciais(especiais = [], agora = Date.now()) {
  const agenda = { especiais: {}, destaque: null, paginas: {} }
  for (const e of agendadosEmOrdem(especiais, agora)) {
    if (slugValido(e.slug) && e.titulo) {
      agenda.paginas[e.slug] = paginaEmBreve(e)
    }
    if (e.tema && slugValido(e.slug) && !agenda.especiais[e.tema]) agenda.especiais[e.tema] = { slug: e.slug, desde: e.publicarEm }
    const painel = agenda.destaque ? null : painelDaInicio(e, chaveDoDia(e.publicarEm))
    if (painel) agenda.destaque = { ...painel, desde: e.publicarEm }
  }
  return agenda
}

/* o que o "Em breve" mostra de um especial agendado (vai no índice; o editor usa na prévia) */
export const paginaEmBreve = (e) => ({ titulo: e.titulo, subtitulo: e.subtitulo || '', desde: e.publicarEm, tema: temaPorId(e.tema) ? e.tema : null, fundo: fundoDoEspecial(e) })

/* o "Em breve" de um especial agendado (do índice), enquanto a hora não chega → { slug, titulo, … } | null */
export function emBreveDoEspecial(ajuste, slug, agora = Date.now()) {
  const p = slugValido(slug) ? ajuste?.agenda?.paginas?.[slug] : null
  return p?.titulo && Number.isInteger(p.desde) && p.desde > agora ? { slug, ...p } : null
}

/*
 * Acabou de abrir (o "Em breve" do índice passou da hora há menos de `margem`): se a página ainda não
 * abriu, é o relógio do aparelho adiantado em relação ao do banco — vale tentar de novo, e não
 * dizer "não encontrada".
 */
export function acabouDeAbrir(ajuste, slug, agora = Date.now(), margem = 2 * 60_000) {
  const p = slugValido(slug) ? ajuste?.agenda?.paginas?.[slug] : null
  return Boolean(p && Number.isInteger(p.desde) && p.desde <= agora && p.desde > agora - margem)
}

/* um agendado do índice que já chegou na hora */
const chegou = (item, agora) => Boolean(item && Number.isInteger(item.desde) && item.desde <= agora)

/* o destaque do índice, se ainda vale hoje (o "até" passa sem o admin mexer); o agendado, chegada a hora, passa na frente */
export function destaqueValendo(ajuste, agora = Date.now()) {
  const agendado = ajuste?.agenda?.destaque
  const d = chegou(agendado, agora) ? agendado : ajuste?.destaque
  if (!d?.slug || !slugValido(d.slug) || !d.secao) return null
  return d.ate && d.ate < chaveDoDia(agora) ? null : d
}

/* o especial do tema (o link da faixa do tema na Início); o agendado do tema, chegada a hora, passa na frente */
export const especialDoTema = (ajuste, temaId, agora = Date.now()) => {
  if (!temaId) return null
  const agendado = ajuste?.agenda?.especiais?.[temaId]
  const slug = chegou(agendado, agora) ? agendado.slug : ajuste?.especiais?.[temaId]
  return slugValido(slug) ? slug : null
}
