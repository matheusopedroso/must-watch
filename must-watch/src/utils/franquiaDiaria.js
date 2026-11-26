/*
 * A franquia diária gratuita do Firestore: 20 mil gravações e 50 mil leituras por dia, que zeram
 * à meia-noite do horário do Pacífico (4h em Brasília; 5h quando acaba o horário de verão dos EUA).
 * O que passa disso num dia de importação pesada é cobrado (o "App Engine" da fatura).
 *
 * A importação em lote conta as gravações que faz (services/contadorGravacoes.js) e, perto do
 * limite, espera a franquia renovar (composables/motorImportacaoLote.js). Só regra, sem rede.
 * Testes em tests/franquia-diaria.test.mjs.
 */
export const FRANQUIA_GRAVACOES = 20_000
export const FRANQUIA_LEITURAS = 50_000
// a importação para antes: o resto do app (uso das pessoas, rotinas, avisos) também grava no mesmo dia
export const LIMITE_DA_IMPORTACAO = 15_000
// as leituras (franquia de 50 mil): as ferramentas automáticas param antes, pelo mesmo motivo
export const LIMITE_LEITURAS_DA_AUTOMACAO = 40_000
// as exclusões têm a própria franquia (20 mil por dia)
export const FRANQUIA_EXCLUSOES = 20_000
export const LIMITE_EXCLUSOES_DA_AUTOMACAO = 15_000

/*
 * Toda ferramenta automática do admin (importação em lote, completar dubladores, nomes e fotos dos
 * personagens, versões) pausa perto do limite grátis do dia e continua sozinha quando renova.
 * uso: { leituras, gravacoes, exclusoes } de hoje NO PROJETO (services/usoReal.js: o Cloud Monitoring +
 * o que este navegador fez depois da consulta) — antes era só o deste navegador, que não via o espelho
 * do servidor (26/11/2026: ~10,7 mil no contador, 77 mil no painel)
 * → o motivo da pausa ("15.200 gravações hoje") ou null
 */
export function motivoDaPausa({ leituras = 0, gravacoes = 0, exclusoes = 0 } = {}, {
  limiteGravacoes = LIMITE_DA_IMPORTACAO, limiteLeituras = LIMITE_LEITURAS_DA_AUTOMACAO, limiteExclusoes = LIMITE_EXCLUSOES_DA_AUTOMACAO,
} = {}) {
  const fmt = (n) => new Intl.NumberFormat('pt-BR').format(n)
  if (gravacoes >= limiteGravacoes) return `${fmt(gravacoes)} gravações hoje no projeto`
  if (leituras >= limiteLeituras) return `${fmt(leituras)} leituras hoje no projeto`
  if (exclusoes >= limiteExclusoes) return `${fmt(exclusoes)} exclusões hoje no projeto`
  return null
}
/*
 * Antes de o admin gravar, perto do limite do dia (services/portaoDeGravacao.js): a pergunta do ui.confirmar.
 *   uso: o mesmo de motivoDaPausa; renovaAs: '04:00' (a hora em que a franquia zera)
 *   titulo / acao: o texto da ação (sem eles, o genérico); caminho: o documento que ia ser gravado
 * → { grupo, titulo, mensagem, confirmar, cancelar } ou null (pode gravar sem perguntar)
 */
export function perguntaPertoDoLimite(uso, renovaAs = '', { titulo = '', acao = '', caminho = '' } = {}) {
  const motivo = motivoDaPausa(uso)
  if (!motivo) return null
  const oQue = acao || `Esta ação grava no banco${caminho ? ` (${caminho})` : ''} e conta no limite`
  return {
    grupo: 'Limite do dia',
    titulo: titulo || 'Continuar mesmo assim?',
    mensagem: `${motivo[0].toUpperCase()}${motivo.slice(1)}, perto do limite grátis do Firestore. ${oQue}${renovaAs ? `; o limite renova às ${renovaAs}` : ''}.`,
    confirmar: 'Continuar mesmo assim',
    cancelar: 'Agora não',
  }
}

// começa um pouco depois da renovação (relógio do aparelho pode estar adiantado)
export const FOLGA_DEPOIS_DA_RENOVACAO = 5 * 60 * 1000
// cada documento de dublador gravado dispara o espelho no servidor (functions/vinculos.js →
// espelharVinculos): o vínculo e a parte do estúdio, ~2 gravações a mais por dublador
export const GRAVACOES_DO_ESPELHO = 2

const DIA = 24 * 60 * 60 * 1000
const FORMATO = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
const noPacifico = (ms) => Object.fromEntries(FORMATO.formatToParts(new Date(ms)).map((p) => [p.type, p.value]))

/* o "dia" da franquia (no Pacífico): '2026-10-27' */
export function diaDaFranquia(ms = Date.now()) {
  const p = noPacifico(ms)
  return `${p.year}-${p.month}-${p.day}`
}

/* quando a franquia zera de novo (ms): a próxima meia-noite do Pacífico */
export function proximaRenovacao(ms = Date.now()) {
  const p = noPacifico(ms)
  const desdeMeiaNoite = ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000 + (ms % 1000)
  return ms - desdeMeiaNoite + DIA
}

/* quanto um lote de gravações gasta da franquia: as do app + o espelho de cada dublador no servidor */
export function custoDasGravacoes(caminhos = []) {
  const dubladores = caminhos.filter((c) => String(c).startsWith('dubladores/')).length
  return caminhos.length + dubladores * GRAVACOES_DO_ESPELHO
}

/* o contador guardado { dia, gravacoes } → quantas hoje (outro dia = zero) */
export const gravacoesDoDia = (contador, ms = Date.now()) => (contador?.dia === diaDaFranquia(ms) ? Number(contador.gravacoes) || 0 : 0)

/* soma no contador (virou o dia: recomeça) */
export const somarGravacoes = (contador, n, ms = Date.now()) => ({ dia: diaDaFranquia(ms), gravacoes: gravacoesDoDia(contador, ms) + Math.max(0, Number(n) || 0) })
