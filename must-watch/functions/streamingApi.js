/*
 * O que as funções da Streaming Availability (Movie of the Night, RapidAPI) dividem: o endereço,
 * os cabeçalhos com a chave (segredo SA_RAPIDAPI_KEY) e a COTA do mês.
 *
 * A cota (plano grátis: 1.000 consultas por mês) é uma só para tudo:
 *   functions/streamingLinks.js      "Onde assistir" com links, título a título (a preferência)
 *   functions/saindoDoStreaming.js   a rotina semanal do "Saindo do streaming"
 * Cada resposta traz quantas consultas sobram (cabeçalho x-ratelimit-api-request-remaining);
 * fica anotado em indices/streamingCota (só as funções leem e gravam).
 */
const API = 'https://streaming-availability.p.rapidapi.com'
const HOST = 'streaming-availability.p.rapidapi.com'

const cabecalhos = (chave) => ({ 'x-rapidapi-key': chave, 'x-rapidapi-host': HOST })

/* quantas consultas sobram, pelo cabeçalho da resposta; null se não veio (sem cabeçalho NÃO é zero) */
function sobraDa(resposta) {
  const bruto = resposta?.headers?.get?.('x-ratelimit-api-request-remaining')
  const sobra = bruto === null || bruto === undefined || bruto === '' ? NaN : Number(bruto)
  return Number.isFinite(sobra) ? sobra : null
}

const refCota = (db) => db.collection('indices').doc('streamingCota')

/* o que sobrava na última consulta (sem anotação: Infinity, ainda não sabe) */
async function lerCota(db) {
  try {
    const restante = Number((await refCota(db).get()).data()?.restante)
    return Number.isFinite(restante) ? restante : Infinity
  } catch {
    return Infinity
  }
}

/* anota a sobra da resposta (sem esperar a gravação) e devolve: número ou null */
function anotarCota(db, resposta) {
  const sobra = sobraDa(resposta)
  if (sobra !== null) refCota(db).set({ restante: sobra, em: Date.now() }).catch(() => {})
  return sobra
}

module.exports = { API, HOST, cabecalhos, sobraDa, lerCota, anotarCota }
