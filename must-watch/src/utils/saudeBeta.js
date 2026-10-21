/*
 * Saúde do beta na Visão geral (components/admin/SaudeBeta.vue): como mostrar o resumo diário
 * (functions/resumoAdmin.js). Só regra. Testes em tests/saude-beta.test.mjs.
 */

/* esta semana × a anterior → { texto: '+3', tom: 'sobe' | 'desce' | 'igual' } */
export function variacao(agora, antes) {
  const a = Number(agora) || 0
  const b = Number(antes) || 0
  const diferenca = a - b
  if (!diferenca) return { texto: 'igual à semana anterior', tom: 'igual' }
  return { texto: `${diferenca > 0 ? '+' : '−'}${Math.abs(diferenca)} que a semana anterior`, tom: diferenca > 0 ? 'sobe' : 'desce' }
}

/* NPS → '+40' / '−10' / '0' */
export const textoNps = (nps) => (nps == null ? '–' : nps > 0 ? `+${nps}` : nps < 0 ? `−${Math.abs(nps)}` : '0')

/* as barras do gráfico de 14 dias: altura em % do maior dia (o dia sem ninguém fica com um traço) */
export function barrasDoGrafico(porDia = []) {
  const maior = Math.max(1, ...porDia.map((d) => Number(d.pessoas) || 0))
  return porDia.map((d) => ({ ...d, altura: Math.max(4, Math.round(((Number(d.pessoas) || 0) / maior) * 100)) }))
}

/* "21/10" a partir de 'AAAA-MM-DD' */
export const diaCurto = (dia = '') => (/^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}` : '')
