/*
 * "Sortear novamente" (botão e puxar para atualizar no celular): até LIMITE_SORTEIOS por dia
 * para quem não é admin. Contado no aparelho, por dia local; vira o dia, zera.
 * Trocar filtros ou o tipo (Todos/Filmes/TV) não conta: é outra lista, não um "de novo".
 * Estado guardado: { dia: '2026-10-08', usados: 3 }
 */
export const LIMITE_SORTEIOS = 5

export function diaLocal(agora = Date.now()) {
  const d = new Date(agora)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// quantos já usou hoje (outro dia ou estado quebrado = 0)
export function usadosHoje(estado, agora = Date.now()) {
  if (!estado || estado.dia !== diaLocal(agora)) return 0
  const n = Number(estado.usados)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export const restantesHoje = (estado, agora = Date.now(), limite = LIMITE_SORTEIOS) =>
  Math.max(0, limite - usadosHoje(estado, agora))

// registra um sorteio: devolve o novo estado
export const registrarSorteio = (estado, agora = Date.now()) =>
  ({ dia: diaLocal(agora), usados: usadosHoje(estado, agora) + 1 })
