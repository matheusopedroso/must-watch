/*
 * Bolão do Oscar no banco (as regras: utils/bolao.js; quem grava: functions/bolao.js).
 * Leituras: o seu palpite (1), o placar geral (1, só depois da cerimônia tem pontos) e cada grupo seu (1).
 */
import { chamarFuncaoFirebase, obterContextoFirestore } from './base.js'

async function lerDoc(...caminho) {
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const snap = await contexto.firestore.getDoc(contexto.firestore.doc(contexto.db, ...caminho))
  return snap.exists() ? snap.data() : null
}

/* { nome, foto, palpites, grupos, pontos?, posicao? } | null */
export async function lerMeuPalpiteFirebase(ano, uid) {
  return uid ? lerDoc('bolao', String(ano), 'palpites', uid) : null
}

/* o placar geral { participantes, apuradas, vencedores, ranking[] } | null (antes da cerimônia, null) */
export const lerPlacarBolaoFirebase = (ano) => lerDoc('bolao', String(ano))

/* os grupos (só os que a pessoa é membro passam pelas regras); o que falhar fica de fora */
export async function lerGruposBolaoFirebase(codigos = []) {
  const grupos = await Promise.all(codigos.map((c) => lerDoc('bolaoGrupos', c).catch(() => null)))
  return grupos.filter(Boolean)
}

export const salvarPalpitesFirebase = (ano, palpites) => chamarFuncaoFirebase('bolaoSalvar', { ano, palpites })
export const grupoBolaoFirebase = (ano, acao, dados = {}) => chamarFuncaoFirebase('bolaoGrupo', { ano, acao, ...dados })
export const apurarBolaoFirebase = (ano) => chamarFuncaoFirebase('bolaoApurarAgora', { ano })
