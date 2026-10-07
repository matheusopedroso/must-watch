/*
 * Escolhas "da semana": fixas por 7 dias e diferentes na semana seguinte.
 * A semana vira à meia-noite do horário do aparelho (não no fuso de Londres).
 */

// número da semana desde 1970, contando os dias pela data local
export function semanaAtual(data = new Date()) {
  const diaLocal = Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) / 86400000
  return Math.floor(diaLocal / 7)
}

// item da lista para esta chave nesta semana: o mesmo a semana toda, sem sorteio aleatório
export function escolherDaSemana(lista = [], chave = '', semana = semanaAtual()) {
  if (!lista.length) return null
  let h = 0
  for (const c of `${semana}|${chave}`) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return lista[h % lista.length]
}
