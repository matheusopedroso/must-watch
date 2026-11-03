/*
 * Avisos: o que SAIU nos últimos 7 dias das séries que você vê e dos títulos que você acompanha.
 * Aparecem na aba "Avisos" dos Ajustes e acendem a bolinha do Perfil (celular) e do sininho (PC).
 * Mesmos dados da faixa "Suas estreias" (resumos do TMDB, em cache): nada no Firestore.
 * Tipos (escolhidos em Ajustes → Avisos, todos ligados por padrão):
 *   episodio  episódio novo de série que você vê ou acompanha
 *   estreia   estreia de série, de temporada (1º episódio ou temporada inteira de uma vez) e de filme
 *   dublagem  título novo no app com a voz de um dublador que você segue
 *   dublada   título das suas listas que ganhou dublagem no app (utils/agoraDubladas.js)
 *   saindo    título das suas listas perto de sair de um streaming (utils/saindoDoStreaming.js):
 *             o único que olha para a FRENTE (dias >= 0), e entra na ordem pela urgência
 *   chegou    título das suas listas que entrou num streaming (utils/saindoDoStreaming.js)
 * Testes em tests/avisos.test.mjs.
 */
import { diasDesde } from '@/utils/inicio'
import { chaveDoDia } from '@/utils/datas'

export const TIPOS_AVISO = [
  { id: 'episodio', rotulo: 'Episódios novos', descricao: 'Das séries que você vê ou acompanha.' },
  { id: 'estreia', rotulo: 'Estreias', descricao: 'Série, temporada ou filme que você acompanha.' },
  { id: 'dublagem', rotulo: 'Vozes que você segue', descricao: 'Título novo com a voz de um dublador que você segue.' },
  { id: 'dublada', rotulo: 'Agora com dublagem', descricao: 'Título das suas listas que ganhou dublagem no app.' },
  { id: 'saindo', rotulo: 'Saindo do streaming', descricao: 'Título das suas listas nos últimos dias de um catálogo.' },
  { id: 'chegou', rotulo: 'Chegou no streaming', descricao: 'Título das suas listas que entrou num catálogo de assinatura ou grátis.' },
  // só no celular (functions/bolao.js): quem está no bolão do ano
  { id: 'bolao', rotulo: 'Bolão do Oscar', descricao: 'Perto de fechar, se faltar palpite, e o seu resultado.' },
]
export const AVISOS_PADRAO = { episodio: true, estreia: true, dublagem: true, dublada: true, saindo: true, chegou: true, bolao: true }

const DIA_MS = 86_400_000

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
 *   dublagens:    avisosDeDublagens() dos dubladores que você segue
 *   dubladas:     avisosDeAgoraDubladas() — títulos das suas listas que ganharam dublagem
 *   saindo:       avisosDeSaida() — títulos das suas listas nos últimos dias de um catálogo
 *   chegadas:     avisosDeChegada() — títulos das suas listas que entraram num catálogo
 *   tipos:        { episodio, estreia, dublagem } — false esconde aquele tipo
 */
export function gerarAvisos({
  resumos = [], vistos = {}, acompanhados = [], dados = {}, jaVisto = () => false,
  agora = Date.now(), tipos = AVISOS_PADRAO, janela = 7, dublagens = [], dubladas = [], saindo = [], chegadas = [],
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

  for (const a of dublagens || []) juntar(a)
  for (const a of dubladas || []) juntar(a)
  for (const a of saindo || []) juntar(a)
  for (const a of chegadas || []) juntar(a)

  return [...porChave.values()]
    .filter((a) => tipos?.[a.tipo] !== false)
    .sort((x, y) => urgencia(y) - urgencia(x) || String(x.titulo).localeCompare(String(y.titulo)))
}

/* a ordem da lista: o que saiu há menos tempo e o que sai antes vêm primeiro (último dia = saiu hoje) */
const urgencia = (a) => (a.tipo === 'saindo' ? -a.dias : a.dias)

/* para onde o aviso leva: episódio, temporada (estreia) ou null (página do título) */
export function destinoDoAviso(a) {
  // só episódio e estreia de série têm página própria; o resto abre o título
  if (!a || a.filme || (a.tipo !== 'estreia' && a.tipo !== 'episodio')) return null
  if (a.tipo === 'estreia') return { name: 'temporada', params: { serieId: a.id, temporada: a.temporada } }
  return { name: 'episodio', params: { serieId: a.id, temporada: a.temporada, episodio: a.episodio } }
}

/*
 * "Saiu hoje", "Saiu ontem", "Há 3 dias" (título novo com uma voz que você segue: "Entrou hoje");
 * saindo do streaming: "Último dia", "Sai amanhã", "Sai em 3 dias"
 */
export function quandoSaiu(dias, tipo = null) {
  if (tipo === 'saindo') return dias === 0 ? 'Último dia' : dias === 1 ? 'Sai amanhã' : `Sai em ${dias} dias`
  const verbo = tipo === 'dublagem' || tipo === 'dublada' || tipo === 'chegou' ? 'Entrou' : 'Saiu'
  if (dias === 0) return `${verbo} hoje`
  if (dias === -1) return `${verbo} ontem`
  return `Há ${Math.abs(dias)} dias`
}

/* para onde leva um item de "Suas estreias" (faixa da Início e "Nos próximos dias" dos Avisos) */
export function destinoDaEstreia(e) {
  if (e?.episodio) return { name: 'episodio', params: { serieId: e.id, temporada: e.temporada, episodio: e.episodio } }
  if (e?.temporadaEstreia) return { name: 'temporada', params: { serieId: e.id, temporada: e.temporadaEstreia } }
  return null
}

/* ─── dubladores que você segue ────────────────────────────────────────────── */

/*
 * As obras de um dublador (dubladores/{id}.obras, ver services/firebase/dublagens/obra.js) que
 * entraram no app nos últimos `janela` dias: [{ dubladorId, dublador, chave, tipo, id, titulo,
 * poster, personagem, adicionadoEm }], um por título (o mesmo título com dois personagens vira
 * um só, com o primeiro). Entradas antigas, sem `adicionadoEm`, nunca contam como novas.
 */
export function novasDublagens(obras, dublador, agora = Date.now(), janela = 7) {
  const limite = agora - janela * DIA_MS
  const porChave = new Map()
  for (const o of obras || []) {
    const quando = Number(o?.adicionadoEm || 0)
    if (!o?.chave || !quando || quando < limite || quando > agora || porChave.has(o.chave)) continue
    porChave.set(o.chave, {
      dubladorId: String(dublador?.id ?? ''),
      dublador: dublador?.nome || '',
      chave: o.chave,
      tipo: o.tipo || String(o.chave).split(':')[0],
      id: Number(o.id) || Number(String(o.chave).split(':')[1]) || null,
      titulo: o.titulo || '',
      poster: o.poster || null,
      personagem: o.personagem || null,
      adicionadoEm: quando,
    })
  }
  return [...porChave.values()].sort((a, b) => b.adicionadoEm - a.adicionadoEm)
}

/* novas dublagens → avisos da lista ("Com a voz de Wendel Bezerra · Goku"); abre o título */
export const avisosDeDublagens = (novas, agora = Date.now()) => (novas || []).map((n) => ({
  chave: `dublagem:${n.dubladorId}:${n.chave}`,
  tipo: 'dublagem',
  chaveTitulo: n.chave,
  id: n.id,
  midiaTipo: n.tipo,
  titulo: n.titulo,
  rotulo: `Com a voz de ${n.dublador}${n.personagem ? ` · ${n.personagem}` : ''}`,
  data: chaveDoDia(n.adicionadoEm),
  dias: diasDesde(chaveDoDia(n.adicionadoEm), agora),
  imagem: n.poster,
}))

/*
 * O que a rotina diária de avisos no celular precisa saber (avisosPush/{uid}, lido por
 * functions/notificacoes.js): séries acompanhadas (inteiras ou por temporada), as pausadas e os
 * dubladores seguidos. Montado aqui para o store e o cartão "Avisos no celular" mandarem igual.
 *   estado: { acompanhando, pausadas } (stores/acompanhamento.js)
 *   vendo:  ids das séries que a pessoa está vendo (os episódios vistos; stores/avisos.js → series),
 *           as mesmas que acendem o sininho — sem elas o app avisava e o celular não. A que já é
 *           acompanhada (inteira ou uma temporada) ou está pausada não entra de novo.
 */
export function inscricaoPush(estado, tipos = {}, vendo = []) {
  const acompanhando = Object.values(estado?.acompanhando || {})
  const pausadas = Object.keys(estado?.pausadas || {})
    .map((chave) => Number(String(chave).split(':')[1]))
    .filter(Boolean)
  const series = acompanhando
    .filter((a) => (a.tipo === 'serie' || a.tipo === 'temporada') && a.id)
    .map((a) => (a.tipo === 'temporada' ? { id: Number(a.id), temporada: Number(a.temporada) } : { id: Number(a.id) }))
  // só as SÉRIES pausadas barram (o número de um filme pausado pode coincidir com o de uma série)
  const seriesPausadas = Object.keys(estado?.pausadas || {}).filter((c) => String(c).startsWith('serie:')).map((c) => Number(String(c).split(':')[1]))
  const ja = new Set([...series.map((s) => s.id), ...seriesPausadas])
  for (const id of (vendo || []).map(Number)) {
    if (!id || ja.has(id)) continue
    ja.add(id)
    series.push({ id })
  }
  return {
    series,
    pausadas,
    dubladores: acompanhando.filter((a) => a.tipo === 'dublador' && a.id).map((a) => String(a.id)),
    tipos: { ...tipos },
  }
}

/*
 * Avisos tirados da lista ("marcar como lido" no item, ou "Limpar"): { chave: quando }, guardado no
 * aparelho. Um aviso dura 7 dias, então a marca vence em VALIDADE_DISPENSA_DIAS e o mapa não cresce.
 */
export const VALIDADE_DISPENSA_DIAS = 14
export function dispensarAvisos(mapa = {}, chaves = [], agora = Date.now(), validadeDias = VALIDADE_DISPENSA_DIAS) {
  const limite = agora - validadeDias * DIA_MS
  const vivos = Object.fromEntries(Object.entries(mapa || {}).filter(([, quando]) => Number(quando) > limite))
  for (const chave of chaves) if (chave) vivos[chave] = agora
  return vivos
}
export const semDispensados = (lista = [], mapa = {}) => lista.filter((a) => !(mapa || {})[a.chave])
