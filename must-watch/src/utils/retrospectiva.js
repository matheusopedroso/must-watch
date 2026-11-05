/*
 * Retrospectiva (views/RetrospectivaView.vue): o resumo do que a pessoa assistiu num período,
 * tirado só do histórico que já está no aparelho — nenhuma consulta. Testes em
 * tests/retrospectiva.test.mjs.
 *
 * O que conta como "assistido no período":
 *   - título com data de quando foi assistido (pelo app ou pelo Trakt). O "já tinha visto" sem
 *     data não entra: não dá para saber quando foi;
 *   - episódio marcado no período (a série entra pelos episódios, mesmo sem data própria);
 *   - filme visto de novo (utils/revisoes.js): cada vez no período conta (horas, dias, meses) e
 *     o filme entra uma vez só; `revisoes` diz quantas foram revisões.
 */
import { generoFavoritoDe } from '@/utils/historico'
import { datasDoItem, ultimaVez } from '@/utils/revisoes'
import { chaveDoDia, formatarData, semPonto } from '@/utils/datas'

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/* duração média para a estimativa de horas (o histórico não guarda a duração de cada um) */
export const MINUTOS_POR_FILME = 110
export const MINUTOS_POR_EPISODIO = 42

/* quando foi assistido de verdade (ms, a vez mais recente), ou null */
export const dataAssistido = (item) => ultimaVez(item)
const quandoEpisodio = (valor) => Number(valor?.quando || valor || 0) || null
const serieDoEpisodio = (chave) => String(chave).split(':s')[0]

/* ─── períodos ─────────────────────────────────────────────────────────────── */

/* 'mes' (o mês atual) ou um ano ('2025') → { id, inicio, fim, rotulo, titulo } */
export function intervaloDoPeriodo(id, agora = Date.now()) {
  const hoje = new Date(agora)
  if (id === 'mes') {
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1).getTime()
    const mes = MESES[hoje.getMonth()]
    return { id, inicio, fim: agora, rotulo: 'Este mês', titulo: `${mes[0].toUpperCase()}${mes.slice(1)} de ${hoje.getFullYear()}` }
  }
  const ano = Number(id) || hoje.getFullYear()
  const inicio = new Date(ano, 0, 1).getTime()
  const fim = Math.min(new Date(ano + 1, 0, 1).getTime() - 1, agora)
  return { id: String(ano), inicio, fim, rotulo: String(ano), titulo: `Seu ${ano}` }
}

/* o mês atual e os anos em que há algo com data (o atual sempre), do mais novo ao mais velho */
export function periodosDisponiveis(itens, episodios, agora = Date.now()) {
  const anos = new Set([new Date(agora).getFullYear()])
  for (const i of itens || []) { const d = dataAssistido(i); if (d) anos.add(new Date(d).getFullYear()) }
  for (const v of Object.values(episodios || {})) { const d = quandoEpisodio(v); if (d) anos.add(new Date(d).getFullYear()) }
  return [
    intervaloDoPeriodo('mes', agora),
    ...[...anos].filter((a) => a <= new Date(agora).getFullYear()).sort((a, b) => b - a).map((a) => intervaloDoPeriodo(String(a), agora)),
  ]
}

/* ─── o resumo ─────────────────────────────────────────────────────────────── */

/* maior sequência de dias seguidos com alguma coisa assistida */
export function maiorSequencia(datas) {
  const dias = [...new Set((datas || []).map((d) => chaveDoDia(new Date(d))))].sort()
  let maior = 0
  let atual = 0
  let anterior = null
  for (const dia of dias) {
    const ontem = anterior && new Date(`${anterior}T12:00:00`)
    if (ontem) ontem.setDate(ontem.getDate() + 1)
    atual = ontem && chaveDoDia(ontem) === dia ? atual + 1 : 1
    maior = Math.max(maior, atual)
    anterior = dia
  }
  return maior
}

/* o índice (0–11 ou 0–6) que mais aparece, ou null */
function maisFrequente(valores) {
  const contagem = new Map()
  for (const v of valores) contagem.set(v, (contagem.get(v) || 0) + 1)
  let melhor = null
  for (const [v, n] of contagem) if (!melhor || n > melhor.total || (n === melhor.total && v < melhor.valor)) melhor = { valor: v, total: n }
  return melhor
}

/*
 * { itens, episodios } do histórico + { inicio, fim } →
 * { filmes, series, episodios, revisoes, maisRevisto, titulos, chaves, horas, genero, favorito, notaMedia, sequencia, mes, diaDaSemana }
 *   filmes / series: [{ ...item, episodiosNoPeriodo }] do mais visto (séries) / mais recente (filmes)
 */
export function resumoDoPeriodo({ itens = [], episodios = {} } = {}, { inicio, fim }) {
  const dentro = (d) => d !== null && d >= inicio && d <= fim
  const porChave = new Map((itens || []).filter((i) => i?.chave).map((i) => [i.chave, i]))

  // filmes: as vezes de cada um que caem no período (visto de novo conta cada vez)
  const vezesNoPeriodo = new Map()
  for (const i of itens || []) {
    if (i?.tipo !== 'filme') continue
    const vezes = datasDoItem(i).filter((d) => dentro(d))
    if (vezes.length) vezesNoPeriodo.set(i.chave, vezes)
  }
  const ultimaNoPeriodo = (i) => Math.max(...vezesNoPeriodo.get(i.chave))
  const filmes = (itens || [])
    .filter((i) => vezesNoPeriodo.has(i?.chave))
    .sort((a, b) => ultimaNoPeriodo(b) - ultimaNoPeriodo(a))
  const sessoesDeFilme = [...vezesNoPeriodo.values()].reduce((n, v) => n + v.length, 0)
  // o mais revisto: o filme com mais vezes no período (2 ou mais); empate, o visto por último
  const [maisRevisto] = filmes
    .map((f) => ({ item: f, vezes: vezesNoPeriodo.get(f.chave).length, ultima: ultimaNoPeriodo(f) }))
    .filter((f) => f.vezes >= 2)
    .sort((a, b) => b.vezes - a.vezes || b.ultima - a.ultima)
  const revisoes = (itens || []).reduce((n, i) => n + (vezesNoPeriodo.has(i?.chave) ? (i.revisoes || []).filter((d) => dentro(Number(d))).length : 0), 0)

  const episodiosPorSerie = new Map()
  const datas = [...vezesNoPeriodo.values()].flat()
  let totalEpisodios = 0
  for (const [chave, valor] of Object.entries(episodios || {})) {
    const d = quandoEpisodio(valor)
    if (!dentro(d)) continue
    totalEpisodios++
    datas.push(d)
    const serie = serieDoEpisodio(chave)
    episodiosPorSerie.set(serie, (episodiosPorSerie.get(serie) || 0) + 1)
  }
  // série: pelos episódios do período ou com data própria no período (ex.: Trakt, sem episódios aqui)
  for (const i of itens || []) {
    if (i?.tipo === 'serie' && dentro(dataAssistido(i)) && !episodiosPorSerie.has(i.chave)) {
      episodiosPorSerie.set(i.chave, 0)
      datas.push(dataAssistido(i))
    }
  }
  const series = [...episodiosPorSerie.entries()]
    .map(([chave, n]) => ({ ...(porChave.get(chave) || { chave, tipo: 'serie' }), episodiosNoPeriodo: n }))
    .sort((a, b) => b.episodiosNoPeriodo - a.episodiosNoPeriodo || (dataAssistido(b) || 0) - (dataAssistido(a) || 0))

  const titulos = [...filmes, ...series]
  const avaliados = titulos.filter((t) => Number(t.notaUsuario) > 0)
  const favorito = [...avaliados].sort((a, b) => Number(b.notaUsuario) - Number(a.notaUsuario) || (dataAssistido(b) || 0) - (dataAssistido(a) || 0))[0] || null
  const mes = maisFrequente(datas.map((d) => new Date(d).getMonth()))
  const dia = maisFrequente(datas.map((d) => new Date(d).getDay()))

  return {
    filmes,
    series,
    episodios: totalEpisodios,
    revisoes,
    maisRevisto: maisRevisto ? { ...maisRevisto.item, vezesNoPeriodo: maisRevisto.vezes } : null,
    titulos: titulos.length,
    chaves: titulos.map((t) => t.chave),
    horas: Math.round((sessoesDeFilme * MINUTOS_POR_FILME + totalEpisodios * MINUTOS_POR_EPISODIO) / 60),
    genero: generoFavoritoDe(titulos.filter((t) => t.genero)),
    favorito,
    notaMedia: avaliados.length ? Math.round((avaliados.reduce((s, t) => s + Number(t.notaUsuario), 0) / avaliados.length) * 10) / 10 : null,
    sequencia: maiorSequencia(datas),
    mes: mes && { nome: MESES[mes.valor], total: mes.total },
    diaDaSemana: dia && { nome: DIAS_DA_SEMANA[dia.valor], total: dia.total },
  }
}

export const vazio = (resumo) => !resumo?.titulos

/* "1 filme" / "12 filmes" */
export const contar = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`

/* ─── faixas da tela ───────────────────────────────────────────────────────── */

const diaEMes = (d) => semPonto(formatarData(d, 'diaMesAbrev'))

/* os itens das faixas (FaixaTitulos): o item do histórico inteiro, para abrir o título */
export const faixaDeSeries = (series) => (series || [])
  .filter((s) => s.titulo)
  .map((s) => ({ ...s, imagem: s.poster, info: s.episodiosNoPeriodo ? contar(s.episodiosNoPeriodo, 'episódio', 'episódios') : 'série' }))

export const faixaDeFilmes = (filmes) => (filmes || [])
  .map((f) => ({ ...f, imagem: f.poster, info: `visto em ${diaEMes(dataAssistido(f))}` }))
