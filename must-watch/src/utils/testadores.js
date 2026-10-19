/*
 * Admin → Testadores: em que pé está cada pessoa do beta. Só as regras; os dados vêm da função
 * testadores (functions/testadores.js) e a tela é views/admin/TestadoresView.vue.
 * Testes em tests/testadores.test.mjs.
 *
 *   novo        entrou há menos de 1 dia
 *   so-entrou   não voltou depois do primeiro dia
 *   fiel        usou nos últimos 7 dias, entrou há 30+ e usou em 8+ dos últimos 30 dias
 *   ativo       usou nos últimos 7 dias
 *   sumiu       voltou algum dia, mas está há mais de 7 sem usar
 */
const DIA = 86_400_000

export const SITUACOES = [
  { id: 'fiel', rotulo: 'Fiel', dica: 'usa com frequência há mais de um mês' },
  { id: 'ativo', rotulo: 'Ativo', dica: 'usou nos últimos 7 dias' },
  { id: 'novo', rotulo: 'Novo', dica: 'entrou nas últimas 24 horas' },
  { id: 'sumiu', rotulo: 'Sumiu', dica: 'voltou alguma vez, mas não usa há mais de 7 dias' },
  { id: 'so-entrou', rotulo: 'Só entrou', dica: 'não voltou depois do primeiro dia' },
]
export const rotuloDaSituacao = (id) => SITUACOES.find((s) => s.id === id)?.rotulo || ''

export function situacaoDe(p = {}, agora = Date.now()) {
  const entrou = Number(p.entrouEm) || 0
  const ultimo = Number(p.ultimoUso) || entrou
  if (entrou && agora - entrou < DIA) return 'novo'
  if (!ultimo || ultimo - entrou < DIA) return 'so-entrou'
  if (agora - ultimo <= 7 * DIA) {
    return agora - entrou >= 30 * DIA && Number(p.diasUso30) >= 8 ? 'fiel' : 'ativo'
  }
  return 'sumiu'
}

/* a contagem por situação (o topo da tela) */
export function resumoDosTestadores(pessoas = [], agora = Date.now()) {
  const contagem = Object.fromEntries(SITUACOES.map((s) => [s.id, 0]))
  for (const p of pessoas) contagem[situacaoDe(p, agora)]++
  return contagem
}

/* quem usa mais primeiro: situação (na ordem de SITUACOES), dias de uso, última vez */
export function ordenarTestadores(pessoas = [], { situacao = '', busca = '', agora = Date.now() } = {}) {
  const ordem = Object.fromEntries(SITUACOES.map((s, i) => [s.id, i]))
  const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const termo = normal(busca).trim()
  return pessoas
    .map((p) => ({ ...p, situacao: situacaoDe(p, agora) }))
    .filter((p) => !situacao || p.situacao === situacao)
    .filter((p) => !termo || normal([p.nome, p.email, p.canal, p.convite].join(' ')).includes(termo))
    .sort((a, b) => ordem[a.situacao] - ordem[b.situacao]
      || (Number(b.diasUso30) || 0) - (Number(a.diasUso30) || 0)
      || (Number(b.ultimoUso) || 0) - (Number(a.ultimoUso) || 0))
}

/* "hoje", "ontem", "há 5 dias", "há 2 meses" */
export function haQuanto(ms, agora = Date.now()) {
  if (!ms) return '—'
  const dias = Math.floor((agora - Number(ms)) / DIA)
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 60) return `há ${dias} dias`
  return `há ${Math.floor(dias / 30)} meses`
}
