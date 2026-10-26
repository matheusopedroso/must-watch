/*
 * "Terminou de ver?" — o que a pessoa abriu no Stremio ou no Nuvio. O addon (functions/addon.js)
 * anota cada título em usuarios/{uid}/configuracoes/addon → comecados.{chave}; a Início pergunta
 * depois (components/TerminouFora.vue). Aqui só a REGRA: quem perguntar e quem descartar.
 * Testes em tests/comecados-fora.test.mjs.
 */
export const ESPERA_MS = 20 * 60_000 // abriu agora: ainda está assistindo
export const VALIDADE_MS = 21 * 24 * 60 * 60_000 // três semanas depois, não pergunta mais
export const MAX_PERGUNTAS = 3

const serieDe = (item) => `serie:${item.id}`

/* já visto aqui no Must Watch? (aí nem pergunta) */
export function comecadoJaVisto(item, historico) {
  if (item.tipo === 'serie') return historico.episodioVisto(serieDe(item), Number(item.temporada), Number(item.episodio))
  return historico.jaAssistiu(`filme:${item.id}`)
}

/*
 * comecados → { perguntar: [itens com a chave], descartar: [chaves] }.
 * Descarta o vencido, o incompleto, o que já foi marcado e, numa série, os episódios anteriores ao
 * mais recente (abriu o E3 e depois o E4: pergunta só do E4). Abriu há pouco: espera.
 */
export function separarComecados(comecados = {}, { agora = Date.now(), jaVisto = () => false } = {}) {
  const descartar = []
  const validos = []
  for (const [chave, item] of Object.entries(comecados || {})) {
    const quando = Number(item?.quando || 0)
    const completo = item?.id && (item.tipo === 'filme' || (item.tipo === 'serie' && item.temporada && item.episodio))
    if (!completo || !quando || agora - quando > VALIDADE_MS || jaVisto(item)) descartar.push(chave)
    else validos.push({ ...item, chave })
  }
  validos.sort((a, b) => b.quando - a.quando)

  const vistas = new Set()
  const perguntar = []
  for (const item of validos) {
    const grupo = item.tipo === 'serie' ? serieDe(item) : item.chave
    if (vistas.has(grupo)) { descartar.push(item.chave); continue }
    vistas.add(grupo)
    if (agora - item.quando >= ESPERA_MS) perguntar.push(item)
  }
  return { perguntar: perguntar.slice(0, MAX_PERGUNTAS), descartar }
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
