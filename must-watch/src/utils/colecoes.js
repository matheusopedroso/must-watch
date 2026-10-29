/*
 * As coleções do Must Watch: franquias e coleções temáticas montadas pelo admin (filmes e séries
 * juntos), abertas para todos. Só regra, sem rede. Testes em tests/colecoes.test.mjs.
 *
 * Duas peças no banco (services/firebase/colecoes.js), para cada tela ler só o que precisa:
 *   colecoes/catalogo   o índice leve, 1 leitura guardada no aparelho: a faixa da Início, a tela
 *                       do admin e o "Está nas coleções" da página do título
 *                       { itens: { [slug]: entrada do catálogo } }
 *   colecoes/{slug}     a coleção inteira, lida só ao abrir a página dela (views/ColecaoView.vue)
 *
 * Entrada do catálogo: { slug, nome, tipo, fundo, total, chaves, inicio, ordem, em, tmdb? }
 *   tmdb: id da coleção do TMDB → a entrada só leva à página automática (/franquia/:id); assim o
 *   admin põe Harry Potter na faixa sem montar nada.
 *
 * Coleção montada: { slug, nome, tipo, descricao, fundo, numerada, listaId, em, titulos: [...] }
 *   cada título já com o que a página usa (nota, votos, data, gêneros): abrir a coleção não
 *   consulta o TMDB. O admin monta numa lista dele e publica pelo ⋮ da lista.
 */
import { NOMES_DE_GENERO } from '@/utils/queroVerHoje'

export const TIPOS_COLECAO = {
  franquia: { rotulo: 'Franquia', descricao: 'Uma história em sequência: a ordem importa' },
  tema: { rotulo: 'Coleção', descricao: 'Títulos reunidos por um tema' },
}
export const tipoDaColecao = (tipo) => (tipo in TIPOS_COLECAO ? tipo : 'tema')
export const rotuloDoTipo = (tipo) => TIPOS_COLECAO[tipoDaColecao(tipo)].rotulo

export const MAX_TITULOS_COLECAO = 300
export const MAX_NOME_COLECAO = 80
export const MAX_DESCRICAO_COLECAO = 600
// o id do índice: nenhuma coleção pode ter esse slug
export const ID_CATALOGO = 'catalogo'

/* "Terror dos anos 80!" → "terror-dos-anos-80" ('' quando não sobra nada; nunca o do índice) */
export function slugDaColecao(nome) {
  const slug = String(nome || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60).replace(/-+$/, '')
  return slug === ID_CATALOGO ? `${slug}-1` : slug
}
export const slugDaFranquiaTmdb = (id) => `tmdb-${Number(id)}`

const texto = (v, max) => String(v ?? '').trim().slice(0, max)
const numero = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null)

/* um título como vai gravado na coleção: só o que a página e o cartão usam */
export function tituloDaColecao(m = {}) {
  const tipo = m.tipo === 'serie' ? 'serie' : 'filme'
  const generoIds = (m.generoIds || []).map(Number).filter(Boolean).slice(0, 4)
  return {
    chave: m.chave || `${tipo}:${m.id}`,
    tipo,
    id: Number(m.id),
    titulo: texto(m.titulo, 200),
    ano: m.ano ? String(m.ano).slice(0, 4) : null,
    data: m.data ? String(m.data).slice(0, 10) : null,
    poster: m.poster || null,
    fundo: m.fundo || null,
    nota: numero(m.nota),
    votos: numero(m.votos),
    ...(generoIds.length ? { generoIds } : m.genero ? { genero: texto(m.genero, 40) } : {}),
  }
}

/* o tipo das chaves "filme:1" / "serie:2" → como chamar o conjunto */
export function unidadeDosTitulos(chavesOuItens = []) {
  const tipos = new Set(chavesOuItens.map((c) => (typeof c === 'string' ? c.split(':')[0] : c?.tipo)).filter(Boolean))
  if (tipos.size === 1 && tipos.has('filme')) return { um: 'filme', varios: 'filmes', rotulo: 'Filmes', cabecalho: 'Os filmes' }
  if (tipos.size === 1 && tipos.has('serie')) return { um: 'série', varios: 'séries', rotulo: 'Séries', cabecalho: 'As séries' }
  return { um: 'título', varios: 'títulos', rotulo: 'Títulos', cabecalho: 'Os títulos' }
}

/*
 * A coleção que vai para o banco, a partir do formulário do admin e dos títulos (na ordem em que
 * devem aparecer). → { colecao, entrada } (a coleção inteira e a linha do catálogo) ou { erro }
 */
export function montarColecao({ slug, nome, tipo, descricao, fundo, numerada, inicio = true, listaId = null, ordem = null, titulos = [] }, agora = Date.now()) {
  const nomeLimpo = texto(nome, MAX_NOME_COLECAO)
  if (!nomeLimpo) return { erro: 'Dê um nome à coleção.' }
  const id = slug || slugDaColecao(nomeLimpo)
  if (!id) return { erro: 'O nome precisa ter letras ou números.' }
  const vistos = new Set()
  const lista = titulos
    .filter((t) => t?.id && (t.tipo === 'filme' || t.tipo === 'serie'))
    .map(tituloDaColecao)
    .filter((t) => !vistos.has(t.chave) && vistos.add(t.chave))
    .slice(0, MAX_TITULOS_COLECAO)
  if (lista.length < 2) return { erro: 'Uma coleção precisa de pelo menos 2 títulos.' }
  const capa = fundo || lista.find((t) => t.fundo)?.fundo || null
  const colecao = {
    slug: id,
    nome: nomeLimpo,
    tipo: tipoDaColecao(tipo),
    descricao: texto(descricao, MAX_DESCRICAO_COLECAO),
    fundo: capa,
    numerada: Boolean(numerada),
    listaId: listaId ? String(listaId) : null,
    em: agora,
    titulos: lista,
  }
  return { colecao, entrada: entradaDoCatalogo(colecao, { inicio, ordem }) }
}

/* a linha do catálogo de uma coleção montada */
export function entradaDoCatalogo(colecao, { inicio = true, ordem = null } = {}) {
  return {
    slug: colecao.slug,
    nome: colecao.nome,
    tipo: tipoDaColecao(colecao.tipo),
    fundo: colecao.fundo || null,
    total: colecao.titulos.length,
    chaves: colecao.titulos.map((t) => t.chave),
    listaId: colecao.listaId || null,
    inicio: Boolean(inicio),
    ordem: numero(ordem),
    em: colecao.em,
  }
}

/* a linha do catálogo de uma franquia do TMDB (services/tmdb/relacionados.js → franquiaDoTmdb) */
export function entradaDaFranquiaTmdb(franquia, { nome, inicio = true, ordem = null } = {}, agora = Date.now()) {
  const filmes = franquia?.filmes || []
  return {
    slug: slugDaFranquiaTmdb(franquia.id),
    nome: texto(nome || franquia.nome, MAX_NOME_COLECAO),
    tipo: 'franquia',
    fundo: franquia.fundo || filmes.find((f) => f.fundo)?.fundo || null,
    total: filmes.length,
    chaves: filmes.map((f) => f.chave),
    tmdb: Number(franquia.id),
    inicio: Boolean(inicio),
    ordem: numero(ordem),
    em: agora,
  }
}

/* o catálogo ({ slug: entrada }) em ordem: a do admin, e o que não tem ordem no fim, mais novo antes */
export function colecoesEmOrdem(catalogo = {}) {
  return Object.values(catalogo || {})
    .filter((e) => e?.slug && e.nome)
    .sort((a, b) => (a.ordem ?? Infinity) - (b.ordem ?? Infinity) || (b.em || 0) - (a.em || 0))
}

/* as que vão na faixa da Início */
export const colecoesDaInicio = (catalogo) => colecoesEmOrdem(catalogo).filter((e) => e.inicio && e.fundo)

/* as coleções montadas em que o título está (as do TMDB a página do filme já mostra) */
export const colecoesDoTitulo = (catalogo, chave) => colecoesEmOrdem(catalogo).filter((e) => !e.tmdb && (e.chaves || []).includes(chave))

/* a coleção montada a partir de uma lista (para o ⋮ da lista saber que já publicou) */
export const colecaoDaLista = (catalogo, listaId) => colecoesEmOrdem(catalogo).find((e) => !e.tmdb && e.listaId && e.listaId === String(listaId)) || null

/* para onde o cartão leva */
export const rotaDaColecao = (e) => (e?.tmdb ? { name: 'franquia', params: { id: e.tmdb } } : { name: 'colecao', params: { slug: e?.slug } })

/* "Franquia · 8 filmes" / "Coleção · 3 de 12 vistos" (o progresso só quando você já viu algum) */
export function infoDaColecao(e, jaViu = () => false) {
  const chaves = e?.chaves || []
  const unidade = unidadeDosTitulos(chaves)
  const vistos = chaves.filter((c) => jaViu(c)).length
  const total = e?.total || chaves.length
  const quanto = vistos ? `${vistos} de ${total} vistos` : `${total} ${total === 1 ? unidade.um : unidade.varios}`
  return `${rotuloDoTipo(e?.tipo)} · ${quanto}`
}

/* sobe (-1) ou desce (+1) uma coleção → { slug: ordem } de todas (a ordem passa a ser explícita) */
export function moverColecao(catalogo, slug, passo) {
  const ordem = colecoesEmOrdem(catalogo).map((e) => e.slug)
  const i = ordem.indexOf(slug)
  const j = i + passo
  if (i < 0 || j < 0 || j >= ordem.length) return null
  ;[ordem[i], ordem[j]] = [ordem[j], ordem[i]]
  return Object.fromEntries(ordem.map((s, k) => [s, k]))
}

/* o próximo número de ordem (a nova entra no fim) */
export const proximaOrdem = (catalogo) => colecoesEmOrdem(catalogo).reduce((m, e) => Math.max(m, e.ordem ?? -1), -1) + 1

/* os gêneros de um título, por id do TMDB ou pelo nome guardado na lista */
export const generosDoTitulo = (t) => ((t?.generoIds || []).length ? t.generoIds.map((id) => NOMES_DE_GENERO[id]).filter(Boolean) : t?.genero ? [t.genero] : [])
