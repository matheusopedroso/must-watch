/*
 * "Terminou de ver?" — o que a pessoa abriu no Stremio ou no Nuvio. O addon (functions/addon.js)
 * anota cada título em usuarios/{uid}/configuracoes/addon → comecados.{chave}; a Início pergunta
 * depois (components/TerminouFora.vue) e a página "Começados" (views/ComecadosView.vue) mostra todos.
 * Aqui só a REGRA: quem perguntar, quem fica na página e quem descartar.
 * "Ainda não" na Início não apaga: grava adiadoEm, e a pergunta só volta se a pessoa reabrir o título
 * depois disso (o addon regrava `quando`; o merge mantém o adiadoEm).
 * Testes em tests/comecados-fora.test.mjs.
 */
export const ESPERA_MS = 20 * 60_000 // abriu agora: ainda está assistindo
export const VALIDADE_MS = 21 * 24 * 60 * 60_000 // três semanas depois, a Início não pergunta mais
export const VALIDADE_LISTA_MS = 90 * 24 * 60 * 60_000 // três meses depois, sai da página também
export const MAX_PERGUNTAS = 3

const serieDe = (item) => `serie:${item.id}`

/* já visto aqui no Must Watch? (aí nem pergunta) */
export function comecadoJaVisto(item, historico) {
  if (item.tipo === 'serie') return historico.episodioVisto(serieDe(item), Number(item.temporada), Number(item.episodio))
  return historico.jaAssistiu(`filme:${item.id}`)
}

/*
 * comecados → { perguntar: [itens com a chave], lista: [itens com a chave], descartar: [chaves] }.
 *   lista: a página — todos os válidos, o mais recente primeiro (série: só o episódio mais recente)
 *   perguntar: a Início — da lista, os de até 3 semanas, abertos há 20 min ou mais, não adiados; no máximo 3
 * Descarta o vencido (3 meses), o incompleto, o que já foi marcado e, numa série, os episódios anteriores ao
 * mais recente (abriu o E3 e depois o E4: fica só o E4).
 */
export function separarComecados(comecados = {}, { agora = Date.now(), jaVisto = () => false } = {}) {
  const descartar = []
  const validos = []
  for (const [chave, item] of Object.entries(comecados || {})) {
    const quando = Number(item?.quando || 0)
    const completo = item?.id && (item.tipo === 'filme' || (item.tipo === 'serie' && item.temporada && item.episodio))
    if (!completo || !quando || agora - quando > VALIDADE_LISTA_MS || jaVisto(item)) descartar.push(chave)
    else validos.push({ ...item, chave })
  }
  validos.sort((a, b) => b.quando - a.quando)

  const vistas = new Set()
  const lista = []
  for (const item of validos) {
    const grupo = item.tipo === 'serie' ? serieDe(item) : item.chave
    if (vistas.has(grupo)) { descartar.push(item.chave); continue }
    vistas.add(grupo)
    lista.push(item)
  }
  const adiado = (item) => Number(item.adiadoEm || 0) >= item.quando
  const perguntar = lista.filter((item) => agora - item.quando >= ESPERA_MS && agora - item.quando <= VALIDADE_MS && !adiado(item))
  return { perguntar: perguntar.slice(0, MAX_PERGUNTAS), lista, descartar }
}

/* "T1E3" no episódio; o ano no filme */
export const detalheDoComecado = (item) => (item.tipo === 'serie' ? `T${item.temporada}E${item.episodio}` : (item.ano ? String(item.ano) : 'Filme'))
export const nomeDoApp = (app) => (app === 'nuvio' ? 'Nuvio' : 'Stremio')

/* o título no formato do histórico (entradaDe) */
export const midiaDoComecado = (item) => ({
  chave: item.tipo === 'serie' ? serieDe(item) : `filme:${item.id}`,
  tipo: item.tipo,
  id: Number(item.id),
  titulo: item.titulo || '',
  ano: item.ano ?? null,
  poster: item.poster ?? null,
  imdb: item.tipo === 'filme' ? item.imdb ?? null : null, // na série, o IMDb que veio é da série: fica de fora
})

/* o filtro da página: todos | filmes | series */
export const filtrarComecados = (lista = [], filtro = 'todos') => (filtro === 'filmes'
  ? lista.filter((i) => i.tipo === 'filme')
  : filtro === 'series' ? lista.filter((i) => i.tipo === 'serie') : lista)
