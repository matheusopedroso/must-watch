/*
 * Desafio do dia (Jogo da voz → aba "Desafio do dia"): 5 perguntas, as MESMAS para todo mundo no
 * dia. Saem dos destaques da semana (indices/dublagemDestaques, que é igual para todos) com um
 * sorteio fixo pela data — sem leitura a mais e sem servidor. Uma vez por dia; quem sai no meio
 * volta para a mesma pergunta.
 *
 * No aparelho: o dia de hoje ({ dia, respostas }) e o histórico ({ ultimoDia, sequencia, melhor,
 * jogados }) — sequência = dias seguidos jogando, como no Wordle. O resultado sai em quadradinhos
 * para colar no WhatsApp ("🟩🟥🟩🟩🟩").
 * Testes em tests/desafio-voz.test.mjs.
 */
import { SITE } from '@/utils/dominio'
import { hashTexto } from '@/utils/vozes'
import { montarRodada, vozesDoJogo } from '@/utils/jogoVoz'

export const PERGUNTAS_DO_DESAFIO = 5
export const CHAVE_DESAFIO = 'mustwatch:desafio-voz'

/* "2026-10-18" (dia local) */
export function diaDoDesafio(agora = Date.now()) {
  const d = new Date(agora)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const diaAnterior = (dia) => {
  const [a, m, d] = dia.split('-').map(Number)
  return diaDoDesafio(new Date(a, m - 1, d - 1, 12).getTime())
}

/* acaso fixo a partir de um texto (mulberry32): a mesma data dá o mesmo sorteio em todo aparelho */
export function sorteioFixo(texto) {
  let s = hashTexto(String(texto)) || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* as perguntas do dia (as vozes em ordem de id: a ordem do documento não muda o sorteio) */
export function perguntasDoDia(destaques, dia) {
  const vozes = vozesDoJogo(destaques).sort((a, b) => a.id.localeCompare(b.id))
  return montarRodada(vozes, { total: PERGUNTAS_DO_DESAFIO, acaso: sorteioFixo(`desafio:${dia}`) })
}

/* o estado guardado → o de hoje (outro dia recomeça) */
export function estadoDeHoje(salvo, dia) {
  return {
    hoje: salvo?.hoje?.dia === dia ? salvo.hoje : { dia, respostas: [] },
    historico: { ultimoDia: null, sequencia: 0, melhor: 0, jogados: 0, ...(salvo?.historico || {}) },
  }
}

/* uma resposta a mais; na última, fecha o dia no histórico */
export function responderDesafio(estado, certa, total = PERGUNTAS_DO_DESAFIO) {
  const { hoje, historico } = estado
  if (hoje.respostas.length >= total) return estado
  const respostas = [...hoje.respostas, Boolean(certa)]
  if (respostas.length < total) return { ...estado, hoje: { ...hoje, respostas } }
  const sequencia = historico.ultimoDia === diaAnterior(hoje.dia) ? historico.sequencia + 1 : 1
  return {
    hoje: { ...hoje, respostas },
    historico: { ultimoDia: hoje.dia, sequencia, melhor: Math.max(historico.melhor || 0, sequencia), jogados: (historico.jogados || 0) + 1 },
  }
}

/* a sequência que vale agora: quem pulou um dia volta a zero (mesmo sem ter jogado hoje) */
export function sequenciaAtual(historico, dia) {
  if (!historico?.ultimoDia) return 0
  return historico.ultimoDia === dia || historico.ultimoDia === diaAnterior(dia) ? historico.sequencia : 0
}

/* "18/10" */
const diaCurto = (dia) => dia.split('-').reverse().slice(0, 2).join('/')

/* o resultado para colar: título, quadradinhos, sequência e o link */
export function textoDoDesafio({ dia, respostas = [], sequencia = 0 }) {
  const acertos = respostas.filter(Boolean).length
  const linhas = [
    `Desafio da voz ${diaCurto(dia)} · Must Watch`,
    `${respostas.map((r) => (r ? '🟩' : '🟥')).join('')} ${acertos}/${respostas.length}`,
  ]
  if (sequencia > 1) linhas.push(`🔥 ${sequencia} dias seguidos`)
  linhas.push(`${SITE}/jogo-da-voz`)
  return linhas.join('\n')
}
