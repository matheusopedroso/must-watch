/*
 * Reação ao episódio: ao marcar como visto, um toque opcional — mais leve que dar nota, e numa
 * série mostra quais episódios marcaram. Fica no aparelho (stores/historico.js → reacoes) e vai
 * no MESMO documento do episódio no Firestore (usuarios/{uid}/episodiosVistos/{id}.reacao):
 * nenhuma gravação ou leitura a mais. Testes em tests/reacoes.test.mjs.
 */
export const REACOES = [
  { id: 'amei', emoji: '😍', rotulo: 'Amei' },
  { id: 'engracado', emoji: '😂', rotulo: 'Engraçado' },
  { id: 'triste', emoji: '😢', rotulo: 'Triste' },
  { id: 'chocado', emoji: '😱', rotulo: 'Chocado' },
]
const POR_ID = new Map(REACOES.map((r) => [r.id, r]))
export const reacaoValida = (id) => (POR_ID.has(id) ? id : null)
export const dadosDaReacao = (id) => POR_ID.get(id) || null

/*
 * O que veio do banco (remoto.reacoes: { chave: id | null }, só as que mudaram na carga
 * incremental) sobre as do aparelho. A do aparelho vale enquanto o episódio está pendente
 * (mudou aqui e ainda não subiu); episódio desmarcado em outro lugar leva a reação junto.
 */
export function aplicarReacoes(local = {}, remoto = {}, pendentes = []) {
  const saida = { ...(local || {}) }
  const pend = new Set(pendentes || [])
  for (const [chave, id] of Object.entries(remoto?.reacoes || {})) {
    if (pend.has(chave)) continue
    const valida = reacaoValida(id)
    if (valida) saida[chave] = valida
    else delete saida[chave]
  }
  for (const chave of remoto?.removidos?.episodios || []) if (!pend.has(chave)) delete saida[chave]
  return saida
}

/* as reações de uma temporada → [{ id, emoji, rotulo, total }] (as que aparecem, mais votada primeiro) */
export function resumoDasReacoes(reacoes = {}, prefixo = '') {
  const contagem = new Map()
  for (const [chave, id] of Object.entries(reacoes || {})) {
    if (!chave.startsWith(prefixo) || !reacaoValida(id)) continue
    contagem.set(id, (contagem.get(id) || 0) + 1)
  }
  return REACOES.filter((r) => contagem.has(r.id)).map((r) => ({ ...r, total: contagem.get(r.id) })).sort((a, b) => b.total - a.total)
}
