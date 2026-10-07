/*
 * Sorteio do dia da Início, guardado no aparelho por combinação de filtros:
 *   { dia: '2026-10-7', sorteios: { '<filtros>': [midia] } }
 * Funções puras: quem chama lê e grava o objeto (localStorage).
 */
export const MAX_SORTEIOS_POR_DIA = 6

// dia local (vira à meia-noite do aparelho)
export const diaLocal = (data = new Date()) => `${data.getFullYear()}-${data.getMonth() + 1}-${data.getDate()}`

// sorteio guardado hoje para estes filtros, ou null
export function lerSorteio(salvo, chave, dia = diaLocal()) {
  return salvo?.dia === dia ? salvo.sorteios?.[chave] || null : null
}

// novo objeto a guardar: descarta dias anteriores e fica com as combinações mais recentes
export function guardarSorteio(salvo, chave, lista, dia = diaLocal(), maximo = MAX_SORTEIOS_POR_DIA) {
  const deHoje = salvo?.dia === dia ? { ...(salvo.sorteios || {}) } : {}
  delete deHoje[chave] // a combinação usada agora vai para o fim (é a mais recente)
  const recentes = Object.entries({ ...deHoje, [chave]: lista }).slice(-maximo)
  return { dia, sorteios: Object.fromEntries(recentes) }
}
