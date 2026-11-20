/*
 * Admin → Visão geral → "Consumo do Firestore": quanto o projeto inteiro leu, gravou e apagou
 * hoje e no mês, contra a cota grátis, e quanto o excedente custa. Os números vêm das métricas
 * oficiais do Firestore (Cloud Monitoring, de hora em hora, com poucos minutos de atraso), pela
 * função consumoFirestore — não gastam leitura do banco. Aqui, só as contas (testáveis).
 * Testes em tests/consumo-firestore.test.mjs.
 *
 * A cota grátis é POR DIA e vira à meia-noite do Pacífico (America/Los_Angeles): 4h ou 5h em
 * Brasília. Por isso o "dia" daqui é o do Pacífico, e o excedente é calculado dia a dia.
 * Preços: a tabela padrão do Firestore (US$ por 100 mil), conferida em 11/2026 em
 * cloud.google.com/firestore/pricing. A região do banco pode ter preço um pouco diferente: é uma
 * estimativa, a fatura é que manda.
 */
import { decimal } from '@/utils/numeros'

export const FUSO_DA_COTA = 'America/Los_Angeles'
export const COTA_GRATIS = { leituras: 50_000, gravacoes: 20_000, exclusoes: 20_000 }
export const PRECO_POR_100_MIL = { leituras: 0.03, gravacoes: 0.09, exclusoes: 0.01 } // US$
export const DOLAR_APROXIMADO = 5.4 // R$ por US$, só para dar a ordem de grandeza
export const TIPOS = ['leituras', 'gravacoes', 'exclusoes']

const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DA_COTA, year: 'numeric', month: '2-digit', day: '2-digit' })
const formatoHora = new Intl.DateTimeFormat('en-US', { timeZone: FUSO_DA_COTA, hour: '2-digit', hourCycle: 'h23' })

// o dia da cota de um instante: "2026-11-16"
export const diaDaCota = (ms) => formatoDia.format(new Date(ms))

// meia-noite do Pacífico de um dia "AAAA-MM-DD", em ms (o fuso é -7h no verão de lá e -8h no inverno)
export function meiaNoiteDaCota(dia) {
  const [a, m, d] = dia.split('-').map(Number)
  for (const horas of [7, 8]) {
    const ms = Date.UTC(a, m - 1, d, horas)
    if (diaDaCota(ms) === dia && formatoHora.format(new Date(ms)) === '00') return ms
  }
  return Date.UTC(a, m - 1, d, 8)
}

// o primeiro instante do mês (da cota) de um instante — de onde a função busca as métricas
export const inicioDoMesDaCota = (ms) => meiaNoiteDaCota(`${diaDaCota(ms).slice(0, 7)}-01`)

// excedente em US$ de um dia { leituras, gravacoes, exclusoes }
export const custoDoDia = (dia) => TIPOS.reduce(
  (soma, t) => soma + (Math.max(0, (dia[t] || 0) - COTA_GRATIS[t]) / 100_000) * PRECO_POR_100_MIL[t], 0)

/*
 * pontos: { leituras: [[ms, n]], gravacoes: [...], exclusoes: [...] } (o fim de cada hora e o
 * total dela, como a função devolve) → o resumo do painel:
 *   { hoje: { dia, leituras, gravacoes, exclusoes, custo, vira }, mes: { custo, projecao, dias },
 *     porDia: [{ dia, leituras, gravacoes, exclusoes, custo }] }
 * Cada ponto conta no dia em que a hora dele COMEÇOU (o ponto vem no fim da hora).
 */
export function resumoDoConsumo(pontos = {}, agora = Date.now()) {
  const dias = new Map()
  for (const t of TIPOS) {
    for (const [fim, n] of pontos[t] || []) {
      const dia = diaDaCota(Number(fim) - 1)
      if (!dias.has(dia)) dias.set(dia, { dia, leituras: 0, gravacoes: 0, exclusoes: 0 })
      dias.get(dia)[t] += Number(n) || 0
    }
  }
  const hojeDia = diaDaCota(agora)
  const mesAtual = hojeDia.slice(0, 7)
  const porDia = [...dias.values()].filter((d) => d.dia.startsWith(mesAtual)).sort((a, b) => a.dia.localeCompare(b.dia))
    .map((d) => ({ ...d, custo: custoDoDia(d) }))
  const hoje = porDia.find((d) => d.dia === hojeDia) || { dia: hojeDia, leituras: 0, gravacoes: 0, exclusoes: 0, custo: 0 }
  const custoMes = porDia.reduce((s, d) => s + d.custo, 0)
  // projeção: o ritmo dos dias JÁ FECHADOS do mês (hoje ainda está pela metade); sem nenhum, o de hoje
  const [a, m] = mesAtual.split('-').map(Number)
  const diasNoMes = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const fechados = porDia.filter((d) => d.dia !== hojeDia)
  const ritmo = fechados.length ? fechados.reduce((s, d) => s + d.custo, 0) / fechados.length : hoje.custo
  const diaDoMes = Number(hojeDia.slice(8, 10))
  const projecao = custoMes - hoje.custo + Math.max(hoje.custo, ritmo) + ritmo * (diasNoMes - diaDoMes)
  // quando a cota vira (a próxima meia-noite do Pacífico)
  const amanha = diaDaCota(meiaNoiteDaCota(hojeDia) + 26 * 3600_000)
  return {
    hoje: { ...hoje, vira: meiaNoiteDaCota(amanha) },
    mes: { custo: custoMes, projecao, dias: porDia.length },
    porDia,
  }
}

// "12.345 de 20.000" → a fração da cota (pode passar de 1)
export const fracaoDaCota = (tipo, n) => (Number(n) || 0) / COTA_GRATIS[tipo]

export const emDolar = (v) => `US$ ${decimal(Number(v) || 0, 2)}`
export const emReais = (v) => `R$ ${decimal((Number(v) || 0) * DOLAR_APROXIMADO, 2)}`

/*
 * As leituras das últimas `horas` horas, hora a hora (para ver QUANDO o consumo acontece: espalhado
 * pela madrugada é robô de busca; um pico às 5h30–6h20 são as rotinas):
 *   → [{ inicio: ms, n }] da mais antiga para a mais nova, com as horas sem leitura em 0
 */
export function leiturasPorHora(pontos = [], agora = Date.now(), horas = 24) {
  const HORA = 3600_000
  const atual = Math.floor(agora / HORA) * HORA
  const lista = Array.from({ length: horas }, (_, i) => ({ inicio: atual - (horas - 1 - i) * HORA, n: 0 }))
  const primeira = lista[0].inicio
  for (const [fim, n] of pontos || []) {
    const inicio = Math.floor((Number(fim) - 1) / HORA) * HORA // o ponto vem no fim da hora
    const i = (inicio - primeira) / HORA
    if (i >= 0 && i < horas) lista[i].n += Number(n) || 0
  }
  return lista
}

/* o nome do serviço da função (o Cloud Run guarda em minúsculas) → o que ela faz, para o painel */
export const FUNCOES_CONHECIDAS = {
  previalink: 'Prévia das páginas (robôs de busca e links compartilhados)',
  avisosespeciais: 'Avisos de especiais (a cada 15 min)',
  avisosmaratona: 'Avisos da maratona (de hora em hora)',
  plutograde: 'Grade da Pluto (a cada 3 h)',
  espelharvinculos: 'Espelho dos vínculos (a cada dublador gravado)',
  img: 'Ponte de imagens',
}
export const descreverFuncao = (nome) => FUNCOES_CONHECIDAS[String(nome || '').toLowerCase()] || ''
