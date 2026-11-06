/*
 * Os números e as faixas do Perfil (components/perfil/PainelPerfil.vue), tirados só do que já
 * está no aparelho (histórico, episódios marcados): nenhuma consulta. Testes em
 * tests/numeros-perfil.test.mjs.
 *
 * O tempo é ESTIMADO (o histórico não guarda a duração de cada um): a mesma média da
 * Retrospectiva — 110 min por filme, 42 min por episódio. Série sem episódio marcado (ex.: veio
 * do Trakt só como "vista") não soma tempo.
 */
import { listasDoPerfil } from '@/utils/perfil'
import { MINUTOS_POR_EPISODIO, MINUTOS_POR_FILME, dataAssistido } from '@/utils/retrospectiva'
import { chaveDoDia } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const quandoEpisodio = (valor) => Number(valor?.quando || valor || 0) || null

/* dias seguidos até hoje (ou até ontem, para a sequência não zerar antes de assistir hoje) */
export function sequenciaAtual(datas, agora = Date.now()) {
  const dias = new Set((datas || []).filter(Boolean).map((d) => chaveDoDia(new Date(d))))
  if (!dias.size) return 0
  const cursor = new Date(agora)
  if (!dias.has(chaveDoDia(cursor))) cursor.setDate(cursor.getDate() - 1)
  let seq = 0
  while (dias.has(chaveDoDia(cursor))) {
    seq++
    cursor.setDate(cursor.getDate() - 1)
  }
  return seq
}

/* minutos → "0 h", "37 h", "1.204 h" (horas cheias: é estimativa, minuto não faz sentido) */
export const formatarHoras = (minutos) => `${numero(Math.round((Number(minutos) || 0) / 60))} h`

/* { itens, episodios } → { filmes, series, episodios, minutos, sequencia } */
export function numerosDoPerfil({ itens = [], episodios = {} } = {}, agora = Date.now()) {
  let filmes = 0
  let series = 0
  const datas = []
  for (const i of itens || []) {
    if (i?.tipo === 'serie') series++
    else if (i?.tipo === 'filme') filmes++
    datas.push(dataAssistido(i))
  }
  const valores = Object.values(episodios || {})
  for (const v of valores) datas.push(quandoEpisodio(v))
  return {
    filmes,
    series,
    episodios: valores.length,
    minutos: filmes * MINUTOS_POR_FILME + valores.length * MINUTOS_POR_EPISODIO,
    sequencia: sequenciaAtual(datas, agora),
  }
}

/*
 * Os assistidos do mais recente para o mais antigo: primeiro os com data de quando viu, depois os
 * "já tinha visto" (sem data), pela ordem em que foram marcados. `limite` corta a faixa.
 */
export function assistidosRecentes(itens, limite = 20) {
  const marcado = (i) => dataAssistido(i) || 0
  const alteracao = (i) => Number(i?.atualizadoEm || 0)
  return [...(itens || [])]
    .filter((i) => i?.chave)
    .sort((a, b) => marcado(b) - marcado(a) || alteracao(b) - alteracao(a))
    .slice(0, limite)
}

/*
 * De qual título vem a cena do banner do Perfil: o filme da vida, a série da vida (Editar perfil)
 * ou o último assistido com código do TMDB. → { tipo, id, fundo } ou null
 */
export function tituloDoBanner(perfil, recentes) {
  const comCodigo = (t) => t?.id && (t.tipo === 'filme' || t.tipo === 'serie')
  const { filmes, series } = listasDoPerfil(perfil || {})
  const escolhido = [...filmes, ...series].find(comCodigo)
  if (escolhido) return { tipo: escolhido.tipo, id: escolhido.id, fundo: null }
  const ultimo = (recentes || []).find(comCodigo)
  return ultimo ? { tipo: ultimo.tipo, id: ultimo.id, fundo: ultimo.fundo || null } : null
}
