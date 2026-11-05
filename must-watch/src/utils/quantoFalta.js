/*
 * "Quanto falta" para terminar a série: episódios já exibidos que a pessoa não marcou, em horas,
 * e — se ela tem visto a série — em quanto tempo termina no ritmo dela.
 *   ritmo: episódios DESTA série marcados nas últimas 4 semanas (o mapa de vistos guarda a data
 *          de cada um); com menos de 2 nesse tempo não há ritmo para estimar.
 *   duração: a do TMDB (episode_run_time); sem ela, 42 min (a mesma estimativa da Retrospectiva)
 *            e o texto avisa com "~".
 * Testes em tests/quanto-falta.test.mjs.
 */
export const MINUTOS_PADRAO = 42
const JANELA_RITMO = 28 * 86_400_000

/* { lancados, vistos, duracao, vistosEm: [ms], agora } → { restantes, minutos, estimado, porSemana, semanas } | null */
export function quantoFalta({ lancados = 0, vistos = 0, duracao = null, vistosEm = [], agora = Date.now() } = {}) {
  const restantes = Math.max(0, (Number(lancados) || 0) - (Number(vistos) || 0))
  if (!restantes) return null
  const temDuracao = Number(duracao) > 0
  const recentes = vistosEm.filter((t) => Number(t) > 0 && agora - Number(t) <= JANELA_RITMO && Number(t) <= agora).length
  const porSemana = recentes >= 2 ? recentes / 4 : null
  return {
    restantes,
    minutos: restantes * (temDuracao ? Number(duracao) : MINUTOS_PADRAO),
    estimado: !temDuracao,
    porSemana,
    semanas: porSemana ? Math.ceil(restantes / porSemana) : null,
  }
}

/* 45 → "45 min"; 600 → "10h"; 90 → "1h30" (meia hora mais próxima) */
export function duracaoCurta(minutos) {
  const m = Math.max(0, Math.round(Number(minutos) || 0))
  if (m < 60) return `${m} min`
  const meias = Math.round(m / 30)
  const horas = Math.floor(meias / 2)
  return meias % 2 ? `${horas}h30` : `${horas}h`
}

/*
 * A linha visível, discreta, embaixo do progresso da série (ProgressoBanner):
 * "Faltam 14 episódios · ~10h · no seu ritmo, ~5 semanas" (sem ritmo, só o começo).
 */
export function textoFaltaCurto(r) {
  const t = textoQuantoFalta(r)
  if (!t) return ''
  if (!r.semanas) return t.linha
  return `${t.linha} · no seu ritmo, ${r.semanas <= 1 ? 'ainda esta semana' : `~${r.semanas} semanas`}`
}

/* → { linha: "Faltam 14 episódios · ~10h", ritmo: "No seu ritmo (3 por semana), termina em ~5 semanas" | '' } */
export function textoQuantoFalta(r) {
  if (!r) return null
  const eps = r.restantes === 1 ? 'Falta 1 episódio' : `Faltam ${r.restantes} episódios`
  const linha = `${eps} · ${r.estimado ? '~' : ''}${duracaoCurta(r.minutos)}`
  if (!r.semanas) return { linha, ritmo: '' }
  const porSemana = r.porSemana >= 1 ? `${Math.round(r.porSemana)} por semana` : 'menos de 1 por semana'
  const prazo = r.semanas <= 1 ? 'ainda esta semana' : `em ~${r.semanas} semanas`
  return { linha, ritmo: `No seu ritmo (${porSemana}), termina ${prazo}` }
}
