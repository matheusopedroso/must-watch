/*
 * "De 0 a 10, quanto você indicaria o Must Watch?" (components/app/PerguntaSatisfacao.vue).
 *
 * Quando perguntar: a pessoa já usa o app há pelo menos 7 dias, em pelo menos 3 dias diferentes
 * (contados no aparelho), e não respondeu. "Agora não" adia 14 dias; depois de 3 adiamentos,
 * não pergunta mais. Uma resposta por conta (satisfacao/{uid}); responder de novo substitui.
 *
 * No admin (Painel → Uso): o NPS = % de promotores (9–10) − % de detratores (0–6), a nota de cada
 * um (0 a 10) e os comentários, dos mais recentes para os mais antigos.
 * Tudo puro: tests/satisfacao.test.mjs.
 */
const DIA_MS = 86_400_000
export const DIAS_DE_CASA = 7
export const DIAS_DE_USO = 3
export const ADIAR_DIAS = 14
export const MAX_ADIAMENTOS = 3
export const MAX_COMENTARIO = 500
export const NOTAS = Array.from({ length: 11 }, (_, i) => i)

const diaLocal = (ms) => new Date(ms).toDateString()

/* mais um dia de uso: { desde, dias, ultimoDia } (abrir várias vezes no mesmo dia conta uma) */
export function registrarUso(uso, agora = Date.now()) {
  const hoje = diaLocal(agora)
  if (!uso?.desde) return { desde: agora, dias: 1, ultimoDia: hoje }
  if (uso.ultimoDia === hoje) return uso
  return { ...uso, dias: (Number(uso.dias) || 0) + 1, ultimoDia: hoje }
}

/* pergunta: { respondidaEm, adiadaEm, adiamentos } */
export function devePerguntar({ uso = null, pergunta = null, agora = Date.now() } = {}) {
  if (!uso?.desde || pergunta?.respondidaEm) return false
  if ((Number(pergunta?.adiamentos) || 0) >= MAX_ADIAMENTOS) return false
  if (pergunta?.adiadaEm && agora - pergunta.adiadaEm < ADIAR_DIAS * DIA_MS) return false
  return agora - uso.desde >= DIAS_DE_CASA * DIA_MS && (Number(uso.dias) || 0) >= DIAS_DE_USO
}

export const adiar = (pergunta, agora = Date.now()) => ({ ...pergunta, adiadaEm: agora, adiamentos: (Number(pergunta?.adiamentos) || 0) + 1 })
export const responder = (pergunta, agora = Date.now()) => ({ ...pergunta, respondidaEm: agora })

/* a resposta que vai para o banco, ou null se a nota não vale */
export function respostaValida({ nota, comentario = '', foco = '' } = {}) {
  const n = Number(nota)
  if (!Number.isInteger(n) || n < 0 || n > 10 || nota === null || nota === '') return null
  return {
    nota: n,
    comentario: String(comentario || '').replace(/\s+/g, ' ').trim().slice(0, MAX_COMENTARIO),
    foco: String(foco || '').slice(0, 20),
  }
}

export const categoria = (nota) => (nota >= 9 ? 'promotor' : nota >= 7 ? 'neutro' : 'detrator')

/* respostas [{ nota, comentario, foco, em }] → o resumo do admin */
export function resumoSatisfacao(respostas = []) {
  const validas = respostas.filter((r) => Number.isInteger(r?.nota) && r.nota >= 0 && r.nota <= 10)
  const total = validas.length
  const conta = { promotor: 0, neutro: 0, detrator: 0 }
  const porNota = NOTAS.map(() => 0)
  for (const r of validas) {
    conta[categoria(r.nota)]++
    porNota[r.nota]++
  }
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0)
  return {
    total,
    promotores: conta.promotor,
    neutros: conta.neutro,
    detratores: conta.detrator,
    nps: total ? pct(conta.promotor) - pct(conta.detrator) : null,
    media: total ? Math.round((validas.reduce((s, r) => s + r.nota, 0) / total) * 10) / 10 : null,
    porNota,
    comentarios: validas.filter((r) => r.comentario).sort((a, b) => (b.em || 0) - (a.em || 0)),
  }
}
