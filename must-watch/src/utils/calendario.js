/*
 * O calendário dos campos de data (components/campos/CampoData.vue), na parte que é só regra:
 * as semanas de um mês, andar entre meses e anos, o que pode ser escolhido e os textos em pt-BR.
 * Datas como "AAAA-MM-DD" (o mesmo valor do <input type="date">), sem fuso: é um dia, não um instante.
 * Testes em tests/calendario.test.mjs.
 */
import { formatarData } from './datas.js'

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
// a semana começa no domingo, como nos calendários do Brasil
export const DIAS_SEMANA = [
  { curto: 'D', nome: 'domingo' }, { curto: 'S', nome: 'segunda' }, { curto: 'T', nome: 'terça' }, { curto: 'Q', nome: 'quarta' },
  { curto: 'Q', nome: 'quinta' }, { curto: 'S', nome: 'sexta' }, { curto: 'S', nome: 'sábado' },
]

const dois = (n) => String(n).padStart(2, '0')
export const isoDe = (ano, mes, dia) => `${ano}-${dois(mes + 1)}-${dois(dia)}` // mes: 0–11
export const ehIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))

/* "2026-11-12" → { ano: 2026, mes: 10, dia: 12 } (ou null) */
export function partesDe(iso) {
  if (!ehIso(iso)) return null
  const [ano, mes, dia] = iso.split('-').map(Number)
  return { ano, mes: mes - 1, dia }
}

export const diasNoMes = (ano, mes) => new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
const diaDaSemana = (ano, mes, dia) => new Date(Date.UTC(ano, mes, dia)).getUTCDay()

/* o mês ao lado: { ano, mes } + n meses */
export function somarMeses({ ano, mes }, n) {
  const total = ano * 12 + mes + n
  return { ano: Math.floor(total / 12), mes: ((total % 12) + 12) % 12 }
}

/* o mesmo dia n dias depois (as setas do teclado) */
export function somarDiasIso(iso, n) {
  const p = partesDe(iso)
  const d = new Date(Date.UTC(p.ano, p.mes, p.dia + n))
  return isoDe(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/* o mesmo dia no mês ao lado (31/jan + 1 mês = 28 ou 29/fev) */
export function somarMesesIso(iso, n) {
  const p = partesDe(iso)
  const alvo = somarMeses(p, n)
  return isoDe(alvo.ano, alvo.mes, Math.min(p.dia, diasNoMes(alvo.ano, alvo.mes)))
}

/* dentro de min/max ("AAAA-MM-DD" ou vazio)? Strings ISO comparam na ordem certa */
export const permitido = (iso, { min = '', max = '' } = {}) => (!min || iso >= min) && (!max || iso <= max)

/* o valor dentro dos limites (o "Hoje" com hoje fora do intervalo vai para a ponta) */
export function limitar(iso, { min = '', max = '' } = {}) {
  if (min && iso < min) return min
  if (max && iso > max) return max
  return iso
}

/*
 * As semanas do mês, sempre 6 (a grade não pula de altura ao trocar de mês), com os dias dos
 * meses vizinhos nas pontas.
 * → [[{ iso, dia, doMes, hoje, escolhido, desativado }, … 7], … 6]
 */
export function semanasDoMes({ ano, mes }, { hoje = '', escolhido = '', min = '', max = '' } = {}) {
  const inicio = diaDaSemana(ano, mes, 1)
  const semanas = []
  for (let s = 0; s < 6; s++) {
    const semana = []
    for (let d = 0; d < 7; d++) {
      const data = new Date(Date.UTC(ano, mes, 1 - inicio + s * 7 + d))
      const iso = isoDe(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate())
      semana.push({
        iso,
        dia: data.getUTCDate(),
        doMes: data.getUTCMonth() === mes,
        hoje: iso === hoje,
        escolhido: iso === escolhido,
        desativado: !permitido(iso, { min, max }),
      })
    }
    semanas.push(semana)
  }
  return semanas
}

/* os 12 anos da página de anos onde está `ano` (2016–2027, 2028–2039…) */
export function anosDaPagina(ano) {
  const inicio = Math.floor(ano / 12) * 12
  return Array.from({ length: 12 }, (_, i) => inicio + i)
}

/* um mês ou um ano inteiro fora dos limites? (os botões das páginas de mês e de ano) */
export function mesPermitido(ano, mes, limites = {}) {
  return permitido(isoDe(ano, mes, diasNoMes(ano, mes)), { min: limites.min }) && permitido(isoDe(ano, mes, 1), { max: limites.max })
}
export const anoPermitido = (ano, limites = {}) => mesPermitido(ano, 11, { min: limites.min }) && mesPermitido(ano, 0, { max: limites.max })

/* os textos: o campo ("qui., 12 de nov. de 2026"), o título do mês e o nome do dia para o leitor de tela */
const meioDia = (iso) => { const p = partesDe(iso); return new Date(p.ano, p.mes, p.dia, 12) }
export const textoDoCampo = (iso) => (ehIso(iso) ? formatarData(meioDia(iso), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const tituloDoMes = ({ ano, mes }) => `${MESES[mes][0].toUpperCase()}${MESES[mes].slice(1)} de ${ano}`
export const nomeDoDia = (iso) => (ehIso(iso) ? formatarData(meioDia(iso), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '')

/* "2026-11-12T20:30" (o datetime-local) ↔ { data, hora: '20:30' } */
export function separarDataHora(valor) {
  const [data = '', hora = ''] = String(valor || '').split('T')
  return { data: ehIso(data) ? data : '', hora: /^\d{2}:\d{2}/.test(hora) ? hora.slice(0, 5) : '' }
}
export const juntarDataHora = (data, hora) => (ehIso(data) ? `${data}T${hora || '00:00'}` : '')
