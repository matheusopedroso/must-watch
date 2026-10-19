/*
 * O "Continuar assistindo", na parte que é só REGRA: como cada fonte vira cartão, como o
 * progresso do Trakt entra na fila, a ordem final e o menu "⋮". Nada aqui consulta ou grava —
 * quem busca é composables/useFilaContinuar.js, quem age é composables/useAcoesContinuar.js.
 * (Quais candidatos têm chance de aparecer, antes de consultar: utils/filaContinuar.js.)
 *
 * Todo cartão tem o mesmo formato:
 *   { chave, id, tipo, titulo, imagem, etiqueta, detalhe, duracao, quando,
 *     temporada, episodio, poster, estreia?, progresso? }
 *
 * Testes em tests/cartao-continuar.test.mjs.
 */
import { carimboDeItem } from '@/utils/filaContinuar'
import { episodiosNoAr } from '@/utils/progressoSerie'
import { quantoFalta, textoQuantoFalta } from '@/utils/quantoFalta'

export const MAX_ITENS = 30

/* "47 min", "1 h 52 min", "2 h" — vazio quando não se sabe */
export function formatarDuracao(minutos) {
  const total = Number(minutos || 0)
  if (!total) return ''
  const horas = Math.floor(total / 60)
  const resto = total % 60
  if (!horas) return `${resto} min`
  return `${horas} h${resto ? ` ${resto} min` : ''}`
}

/* "03/10" se a data ainda não chegou (o próximo episódio não saiu); senão, nada */
export function dataFutura(iso, hoje = new Date()) {
  if (!iso) return null
  const [a, m, d] = String(iso).split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const dia = new Date(hoje)
  dia.setHours(0, 0, 0, 0)
  if (data <= dia) return null
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/* quanto falta para terminar (sem os especiais, como o total no ar) — '' quando em dia */
function faltaDaSerie(grupo, serie, hoje) {
  const vistos = grupo.episodios.filter((e) => Number(e.temporada) > 0)
  const r = quantoFalta({
    lancados: episodiosNoAr(serie), vistos: vistos.length, duracao: serie.duracao,
    vistosEm: vistos.map((e) => Number(e.quando || 0)), agora: hoje.getTime(),
  })
  return textoQuantoFalta(r)?.linha || ''
}

/*
 * Série com episódios vistos → cartão do próximo episódio (services/proximoEpisodio.js).
 * A data é a do último episódio ASSISTIDO (não do mais avançado), ou a da série no histórico
 * (Trakt ou app), a que for maior.
 */
export function cartaoDaSerie(grupo, { serie, temporada, episodio }, registroHistorico = null, hoje = new Date()) {
  const ultimoVisto = Math.max(0, ...grupo.episodios.map((e) => Number(e.quando || 0)))
  return {
    chave: grupo.serieChave,
    id: grupo.id,
    tipo: 'serie',
    titulo: serie.name,
    imagem: episodio.imagem || serie.backdrop_path || serie.poster_path || null,
    etiqueta: `T${temporada} · E${episodio.numero}`,
    detalhe: episodio.nome || 'Próximo episódio',
    duracao: formatarDuracao(episodio.duracao),
    quando: Math.max(ultimoVisto, registroHistorico ? carimboDeItem(registroHistorico) : 0),
    temporada,
    episodio: episodio.numero,
    poster: serie.poster_path || null,
    // episódio ainda não lançado (você está em dia): o cartão mostra a data de estreia
    estreia: dataFutura(episodio.data, hoje),
    // "Faltam 14 episódios · ~10h" (utils/quantoFalta.js), com o resumo que já veio para achar o próximo
    falta: faltaDaSerie(grupo, serie, hoje),
  }
}

/*
 * Filme só entra pela METADE (o progresso do Trakt, cartaoDoProgresso): filme assistido até o
 * fim não tem o que continuar. Antes, todo filme do histórico entrava — e marcar um como visto
 * (no cartão ou na página do título) o trazia de volta para o topo, com a data de hoje.
 */

/*
 * Série marcada à mão, sem nenhum episódio registrado → cartão que abre a página da série.
 * "Vi antes" marcado à mão é série terminada: não há o que continuar (as do Trakt seguem).
 */
export function seriesManuais(itensDoHistorico, chavesComEpisodios) {
  return (itensDoHistorico || [])
    .filter((item) => item?.tipo === 'serie' && !chavesComEpisodios.has(item.chave)
      && !(item.visto === 'antes' && item.origem !== 'trakt'))
    .map((item) => ({
      chave: item.chave,
      id: Number(item.id),
      tipo: item.tipo,
      titulo: item.titulo,
      imagem: item.fundo || item.poster || null,
      etiqueta: 'Série',
      detalhe: item.ano ? String(item.ano) : 'Série',
      duracao: '',
      quando: carimboDeItem(item),
      temporada: null,
      episodio: null,
      poster: item.poster || null,
    }))
}

/* o que está pela metade no Trakt e NÃO estava na fila → cartão (precisa do resumo do TMDB) */
export function cartaoDoProgresso(chave, p, resumo) {
  if (!resumo) return null
  const base = { chave, id: p.id, quando: Number(p.pausadoEm || 0), progresso: p.progresso }
  if (p.tipo === 'filme') {
    return {
      ...base, tipo: 'filme', titulo: resumo.titulo,
      imagem: resumo.fundo || resumo.poster, etiqueta: 'Filme',
      detalhe: resumo.ano || 'Filme', duracao: formatarDuracao(resumo.duracao),
      temporada: null, episodio: null, poster: resumo.poster,
    }
  }
  return {
    ...base, tipo: 'serie', titulo: resumo.name,
    imagem: resumo.backdrop_path || resumo.poster_path,
    etiqueta: `T${p.temporada} · E${p.episodio}`,
    detalhe: 'Você parou no meio', duracao: '',
    temporada: p.temporada, episodio: p.episodio, poster: resumo.poster_path,
  }
}

/*
 * O progresso do Trakt sobre quem JÁ está na fila (devolve uma fila nova, sem mexer na antiga):
 *  - ganha a porcentagem e, se foi pausado depois da última vez que foi assistido, sobe —
 *    parar no meio ontem é mais recente que terminar um episódio na semana passada;
 *  - na série, o cartão aponta para o episódio PAUSADO: quem parou no meio do T2E7 quer voltar
 *    para o T2E7;
 *  - acima de 95% (`terminado`) o servidor já marcou como assistido e o título sai — a não ser
 *    que tenha sido visto DEPOIS: aí é outra sessão, e ele volta normalmente.
 */
export function aplicarProgressoNaFila(fila, mapa = {}) {
  return (fila || []).flatMap((item) => {
    const p = mapa[item.chave]
    if (!p) return [item]
    if (p.terminado) return Number(item.quando || 0) <= Number(p.pausadoEm || 0) ? [] : [item]
    const novo = { ...item, progresso: p.progresso, quando: Math.max(Number(item.quando || 0), Number(p.pausadoEm || 0)) }
    if (p.tipo === 'serie' && p.temporada && p.episodio) {
      Object.assign(novo, { temporada: p.temporada, episodio: p.episodio, etiqueta: `T${p.temporada} · E${p.episodio}` })
    }
    return [novo]
  })
}

/*
 * As chaves do progresso que ainda não estão na fila e não terminaram: as candidatas a entrar.
 * Filme pausado que depois foi marcado como assistido (`assistidoEm`, a data do histórico)
 * também fica de fora: a pessoa disse que terminou.
 */
export const progressoDeFora = (mapa = {}, naFila = new Set(), assistidoEm = () => 0) =>
  Object.keys(mapa).filter((chave) => {
    const p = mapa[chave]
    if (naFila.has(chave) || p?.terminado) return false
    return p?.tipo !== 'filme' || Number(assistidoEm(chave) || 0) < Number(p.pausadoEm || 0)
  })

/*
 * A fila final: sem o que a pessoa tirou daqui (volta se assistir algo novo dele) nem as
 * séries pausadas, da mais recente para a mais antiga (empate: pelo nome), no máximo MAX_ITENS.
 */
export function ordenarFila(itens, { estaOculto = () => false, estaPausada = () => false } = {}, max = MAX_ITENS) {
  return (itens || [])
    .filter((item) => !estaOculto(item.chave, item.quando) && !estaPausada(item.chave))
    .sort((a, b) => (Number(b.quando || 0) - Number(a.quando || 0))
      || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'))
    .slice(0, max)
}

/* página "Onde assistir" do TMDB: lista os streamings com link direto para o título */
export const linkOndeAssistir = (item) =>
  `https://www.themoviedb.org/${item.tipo === 'serie' ? 'tv' : 'movie'}/${item.id}/watch?locale=BR`

/* as opções do "⋮" de um cartão (ModalAcoes) */
export function opcoesDoCartao(item) {
  if (!item) return []
  return [
    item.tipo === 'serie' && item.temporada && !item.estreia && {
      id: 'visto', icone: '✓', rotulo: `Marcar ${item.etiqueta} como visto`, descricao: 'O card passa para o próximo episódio',
    },
    item.tipo === 'filme' && {
      id: 'assisti', icone: '✓', rotulo: 'Já assisti', descricao: 'Entra em Assistidos e sai desta faixa',
    },
    { id: 'onde', icone: '▶', rotulo: 'Onde assistir', descricao: 'Abre a lista de streamings do TMDB', href: linkOndeAssistir(item) },
    item.tipo === 'serie' && {
      id: 'pausar', icone: 'pausar', rotulo: 'Pausar série', descricao: 'Sai daqui e de "Suas estreias" até você retomar (na página da série)',
    },
    { id: 'remover', icone: '✕', rotulo: 'Remover do Continuar assistindo', descricao: 'Volta se você assistir algo novo dele', perigo: true },
  ].filter(Boolean)
}

/* para onde o cartão leva: o episódio (série com próximo episódio) ou a página do título */
export function destinoDoCartao(item) {
  if (item.tipo === 'serie' && item.temporada && item.episodio) {
    return { name: 'episodio', params: { serieId: item.id, temporada: item.temporada, episodio: item.episodio } }
  }
  return { name: 'detalhes', params: { tipo: item.tipo || 'serie', id: item.id } }
}
