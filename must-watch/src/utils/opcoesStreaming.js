/*
 * "Onde assistir" com links (components/OpcoesStreaming.vue): as opções da Streaming Availability
 * (functions/streamingLinks.js) viram uma linha por streaming — ou por canal dentro dele
 * ("Universal+ no Prime Video") —, com aluguel e compra juntos. Testes em tests/opcoes-streaming.test.mjs.
 */
export const DIAS_AVISO_SAIDA = 60
const ORDEM = { gratis: 0, assinatura: 1, canal: 2, aluguel: 3, compra: 4 }
const NOME_TIPO = { gratis: 'Grátis', assinatura: 'Assinatura', canal: 'Canal', aluguel: 'Aluguel', compra: 'Compra' }

/* "2026-01-17" → dias até lá (negativo = já passou) */
function diasAte(iso, hoje) {
  const [a, m, d] = String(iso || '').split('-').map(Number)
  if (!a || !m || !d) return null
  const alvo = Date.UTC(a, m - 1, d)
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((alvo - base) / 86_400_000)
}

/* "17/01" (ou "17/01/2027" se for de outro ano) */
export function dataCurtaDeSaida(iso, hoje = new Date()) {
  const [a, m, d] = String(iso).split('-')
  return `${d}/${m}${Number(a) !== hoje.getFullYear() ? `/${a}` : ''}`
}

/*
 * opcoes → [{ chave, servico, canal, link, rotulos: ['Aluguel R$ 9,90', 'Compra R$ 29,90'], dublado, saiEm }]
 * saiEm só quando a saída está perto (a API marca "expiresSoon" ou faltam até DIAS_AVISO_SAIDA dias).
 */
export function linhasDeStreaming(opcoes = [], hoje = new Date()) {
  const grupos = new Map()
  const ordenadas = [...(opcoes || [])].sort((a, b) => (ORDEM[a.tipo] ?? 9) - (ORDEM[b.tipo] ?? 9))
  for (const o of ordenadas) {
    if (!o?.servico?.id || !o.link) continue
    const chave = `${o.servico.id}:${o.canal?.id || ''}`
    if (!grupos.has(chave)) grupos.set(chave, { chave, servico: o.servico, canal: o.canal || null, link: o.link, rotulos: [], dublado: false, saiEm: null, ordem: ORDEM[o.tipo] ?? 9 })
    const g = grupos.get(chave)
    const rotulo = o.tipo === 'canal' ? `Canal no ${o.servico.nome}` : `${NOME_TIPO[o.tipo] || o.tipo}${o.preco ? ` ${o.preco}` : ''}`
    if (!g.rotulos.includes(rotulo)) g.rotulos.push(rotulo)
    g.dublado ||= Boolean(o.dublado)
    const dias = diasAte(o.saiEm, hoje)
    if (o.saiEm && dias !== null && dias >= 0 && (o.saiEmBreve || dias <= DIAS_AVISO_SAIDA) && (!g.saiEm || o.saiEm < g.saiEm)) g.saiEm = o.saiEm
  }
  return [...grupos.values()].sort((a, b) => a.ordem - b.ordem).map(({ ordem, ...linha }) => linha)
}
