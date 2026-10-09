/*
 * Avisos: o que SAIU nos últimos 7 dias das séries que você vê e dos títulos que você acompanha.
 * Aparecem na aba "Avisos" dos Ajustes e acendem a bolinha do Perfil (celular) e do sininho (PC).
 * Mesmos dados da faixa "Suas estreias" (resumos do TMDB, em cache): nada no Firestore.
 * Tipos (escolhidos em Ajustes → Avisos, todos ligados por padrão):
 *   episodio  episódio novo de série que você vê ou acompanha
 *   estreia   estreia de série, de temporada (1º episódio ou temporada inteira de uma vez) e de filme
 * Testes em tests/avisos.test.mjs.
 */
import { diasDesde } from '@/utils/inicio'

export const TIPOS_AVISO = [
  { id: 'episodio', rotulo: 'Episódios novos', descricao: 'Das séries que você vê ou acompanha.' },
  { id: 'estreia', rotulo: 'Estreias', descricao: 'Série, temporada ou filme que você acompanha.' },
]
export const AVISOS_PADRAO = { episodio: true, estreia: true }

const chaveEpisodio = (id, t, e) => `serie:${id}:s${t}e${e}`

/* aviso de um episódio já no ar (ou null): série nova, temporada nova, temporada inteira ou episódio */
function avisoDoEpisodio(serie, ep, { vistos, agora, janela, titulo, poster }) {
  if (!serie?.id || !ep?.data) return null
  const dias = diasDesde(ep.data, agora)
  if (dias === null || dias > 0 || dias < -janela) return null
  const chave = chaveEpisodio(serie.id, ep.temporada, ep.episodio)
  if (chave in (vistos || {})) return null
  const estreiaTemporada = (serie.seasons || []).find((t) => Number(t.season_number) === Number(ep.temporada))?.air_date
  // streaming que solta a temporada toda no mesmo dia: o último episódio saiu junto com o 1º
  const inteira = Number(ep.episodio) > 1 && estreiaTemporada === ep.data
  const estreia = Number(ep.episodio) === 1 || inteira
  let rotulo
  if (inteira) rotulo = `Temporada ${ep.temporada} completa`
  else if (estreia) rotulo = Number(ep.temporada) === 1 ? 'Estreia da série' : `Estreia da temporada ${ep.temporada}`
  else rotulo = `T${ep.temporada} · E${ep.episodio}${ep.nome ? ` · ${ep.nome}` : ''}`
  return {
    chave,
    tipo: estreia ? 'estreia' : 'episodio',
    chaveTitulo: `serie:${serie.id}`,
    id: serie.id,
    midiaTipo: 'serie',
    titulo: titulo || serie.name,
    temporada: Number(ep.temporada),
    episodio: Number(ep.episodio),
    temporadaInteira: inteira,
    rotulo,
    data: ep.data,
    dias,
    imagem: ep.imagem || serie.backdrop_path || serie.poster_path || poster || null,
  }
}

/*
 * → avisos, do mais recente para o mais antigo, sem repetir episódio (estreia vence episódio)
 *   resumos:      resumoSerie das séries que você vê (sem as pausadas)
 *   vistos:       historico.episodiosVistos
 *   acompanhados: acompanhamento.listaAcompanhando() sem as pausadas
 *   dados:        chave do acompanhado → resumoSerie (série/temporada) ou estreiaDoFilme (filme)
 *   tipos:        { episodio, estreia } — false esconde aquele tipo
 */
export function gerarAvisos({
  resumos = [], vistos = {}, acompanhados = [], dados = {}, jaVisto = () => false,
  agora = Date.now(), tipos = AVISOS_PADRAO, janela = 7,
} = {}) {
  const porChave = new Map()
  const juntar = (aviso) => {
    if (!aviso) return
    const atual = porChave.get(aviso.chave)
    if (!atual || (atual.tipo === 'episodio' && aviso.tipo === 'estreia')) porChave.set(aviso.chave, aviso)
  }
  const ctx = { vistos, agora, janela }

  for (const s of resumos || []) juntar(avisoDoEpisodio(s, s?.ultimoEpisodio, ctx))

  for (const a of acompanhados || []) {
    const d = dados[a.chave]
    if (!d) continue
    if (a.tipo === 'filme') {
      const dias = diasDesde(d.data, agora)
      if (dias === null || dias > 0 || dias < -janela || jaVisto(a.chave)) continue
      juntar({
        chave: a.chave, tipo: 'estreia', chaveTitulo: a.chave, id: a.id, midiaTipo: 'filme', filme: true,
        titulo: a.titulo || d.titulo, rotulo: 'Estreia do filme', data: d.data, dias,
        imagem: d.fundo || d.poster || a.poster || null,
      })
      continue
    }
    const ultimo = d.ultimoEpisodio
    // temporada acompanhada: só os episódios dela
    if (a.tipo === 'temporada' && Number(ultimo?.temporada) !== Number(a.temporada)) continue
    juntar(avisoDoEpisodio(d, ultimo, { ...ctx, titulo: a.titulo, poster: a.poster }))
  }

  return [...porChave.values()]
    .filter((a) => tipos?.[a.tipo] !== false)
    .sort((x, y) => y.dias - x.dias || String(x.titulo).localeCompare(String(y.titulo)))
}

/* para onde o aviso leva: episódio, temporada (estreia) ou null (página do título) */
export function destinoDoAviso(a) {
  if (!a || a.filme) return null
  if (a.tipo === 'estreia') return { name: 'temporada', params: { serieId: a.id, temporada: a.temporada } }
  return { name: 'episodio', params: { serieId: a.id, temporada: a.temporada, episodio: a.episodio } }
}

/* "Saiu hoje", "Saiu ontem", "Há 3 dias" */
export function quandoSaiu(dias) {
  if (dias === 0) return 'Saiu hoje'
  if (dias === -1) return 'Saiu ontem'
  return `Há ${Math.abs(dias)} dias`
}

/* para onde leva um item de "Suas estreias" (faixa da Início e "Nos próximos dias" dos Avisos) */
export function destinoDaEstreia(e) {
  if (e?.episodio) return { name: 'episodio', params: { serieId: e.id, temporada: e.temporada, episodio: e.episodio } }
  if (e?.temporadaEstreia) return { name: 'temporada', params: { serieId: e.id, temporada: e.temporadaEstreia } }
  return null
}
