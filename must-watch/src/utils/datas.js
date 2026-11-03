/*
 * Datas e horas em pt-BR, num lugar só. Cada formato vira um Intl.DateTimeFormat criado uma vez e
 * reaproveitado (o toLocaleString com opções monta um novo a cada chamada, o que pesa em listas).
 * Todas aceitam ms, texto ISO ou Date e devolvem '' sem data (ou com data inválida); o "—" ou o
 * "nunca" fica com quem chama: dataHora(x) || '—'.
 *   dataHora       03/11/2026, 12:31          admin: quando foi gravado, enviado, gerado
 *   dataNumerica   03/11/2026
 *   diaMesHora     03/11, 12:31
 *   hora           12:31
 *   diaMesCurto    03 de nov.
 *   diaMesOuAno    3 de nov. (de 2025, quando não é o ano de `agora`)
 *   formatarData(valor, 'dataCurta' | { …opções do Intl })   os demais (FORMATOS, abaixo)
 *   chaveDoDia     2026-11-03 (o dia local: chave de "visto hoje", sequência de dias, data do TMDB)
 * As datas só de dia do TMDB ("2026-11-03") passam por dataDoDia: no fuso daqui, o new Date() do
 * texto puro cairia no dia anterior.
 * Sem o atalho @/ nos imports: a cadeia do vite.config.js (utils/paginaServidor.js) pode chegar aqui.
 */
const LOCAL = 'pt-BR'

export const FORMATOS = {
  dataNumerica: {}, // 03/11/2026
  dataHora: { dateStyle: 'short', timeStyle: 'short' }, // 03/11/2026, 12:31
  diaMesHora: { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }, // 03/11, 12:31
  hora: { hour: '2-digit', minute: '2-digit' }, // 12:31
  diaMes: { day: '2-digit', month: '2-digit' }, // 03/11
  diaMesCurto: { day: '2-digit', month: 'short' }, // 03 de nov.
  dataCurta: { day: '2-digit', month: 'short', year: 'numeric' }, // 03 de nov. de 2026
  diaMesAbrev: { day: 'numeric', month: 'short' }, // 3 de nov.
  diaMesAnoAbrev: { day: 'numeric', month: 'short', year: 'numeric' }, // 3 de nov. de 2026
  dataExtenso: { day: '2-digit', month: 'long', year: 'numeric' }, // 03 de novembro de 2026
  semana: { weekday: 'long' }, // terça-feira
}

const formatadores = new Map()
function formatador(formato) {
  const opcoes = typeof formato === 'string' ? FORMATOS[formato] : formato
  if (!opcoes) throw new Error(`Formato de data desconhecido: ${formato}`)
  const chave = typeof formato === 'string' ? formato : JSON.stringify(opcoes)
  if (!formatadores.has(chave)) formatadores.set(chave, new Intl.DateTimeFormat(LOCAL, opcoes))
  return formatadores.get(chave)
}

/* ms, ISO ou Date → Date válida (ou null) */
export function paraData(valor) {
  if (valor === null || valor === undefined || valor === '' || valor === 0) return null
  const data = valor instanceof Date ? valor : new Date(valor)
  return Number.isNaN(data.getTime()) ? null : data
}

/* "2026-11-03": o dia LOCAL de um instante (ms ou Date): chave de dia e o formato do TMDB */
export function chaveDoDia(valor = Date.now()) {
  const d = valor instanceof Date ? valor : new Date(valor)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/* "2026-11-03" → o dia 3 no fuso daqui (meia-noite); data incompleta ("2026") → null */
export function dataDoDia(iso) {
  const [ano, mes, dia] = String(iso || '').slice(0, 10).split('-').map(Number)
  return ano && mes && dia ? new Date(ano, mes - 1, dia) : null
}

export function formatarData(valor, formato = 'dataNumerica') {
  const data = paraData(valor)
  return data ? formatador(formato).format(data) : ''
}

export const dataHora = (valor) => formatarData(valor, 'dataHora')
export const dataNumerica = (valor) => formatarData(valor, 'dataNumerica')
export const diaMesHora = (valor) => formatarData(valor, 'diaMesHora')
export const hora = (valor) => formatarData(valor, 'hora')
export const diaMesCurto = (valor) => formatarData(valor, 'diaMesCurto')

/* "3 de nov." — e "3 de nov. de 2025" quando não é o ano de `agora` */
export function diaMesOuAno(valor, agora = Date.now()) {
  const data = paraData(valor)
  if (!data) return ''
  return formatarData(data, data.getFullYear() === new Date(agora).getFullYear() ? 'diaMesAbrev' : 'diaMesAnoAbrev')
}

/* "terça", "sábado": o dia da semana sem o "-feira" */
export const diaDaSemana = (valor) => formatarData(valor, 'semana').split('-')[0]

/* "3 de nov" no lugar de "3 de nov.": para os rótulos curtos (selos, faixas) */
export const semPonto = (texto) => String(texto || '').replace('.', '')
